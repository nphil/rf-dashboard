"""Optional native Home Assistant button entities for virtual IR remotes."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN
from .ir_bridges import IrBridgeManager
from .ir_store import IrRemoteStore

_LOGGER = logging.getLogger(__name__)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up dynamic virtual remote button entities."""
    runtime = hass.data[DOMAIN]
    store: IrRemoteStore = runtime["store"]
    bridges: IrBridgeManager = runtime["bridges"]

    active_entities: dict[str, VirtualIrButton] = {}

    @callback
    def _sync_entities() -> None:
        desired: dict[str, tuple[dict[str, Any], dict[str, Any]]] = {}
        for remote in store.list_remotes():
            if not remote.get("deployed") or not remote.get("expose_entities"):
                continue
            for button in remote.get("buttons", []):
                if button.get("kind") != "button" or not button.get("signal"):
                    continue
                uid = f"{DOMAIN}_{remote['id']}_{button['id']}"
                desired[uid] = (remote, button)

        # Add new or update existing button entities.
        to_add: list[VirtualIrButton] = []
        for uid, (remote, button) in desired.items():
            if uid in active_entities:
                active_entities[uid].update_definition(remote, button)
            else:
                ent = VirtualIrButton(entry.entry_id, store, bridges, remote, button, uid)
                active_entities[uid] = ent
                to_add.append(ent)

        if to_add:
            async_add_entities(to_add)

        # Cleanly remove button entities whose remote/button was removed or un-exposed.
        ent_reg = er.async_get(hass)
        stale_uids = [uid for uid in active_entities if uid not in desired]
        for uid in stale_uids:
            ent = active_entities.pop(uid)
            if ent.entity_id and (reg_entry := ent_reg.async_get(ent.entity_id)):
                ent_reg.async_remove(reg_entry.entity_id)
            else:
                hass.async_create_task(ent.async_remove())

        # Clean up virtual devices that no longer have any exposed remotes.
        active_remote_ids = {
            r["id"]
            for r in store.list_remotes()
            if r.get("deployed") and r.get("expose_entities")
        }
        dev_reg = dr.async_get(hass)
        for dev in dr.async_entries_for_config_entry(dev_reg, entry.entry_id):
            for dom, ident in dev.identifiers:
                if dom == DOMAIN and ident not in active_remote_ids:
                    dev_reg.async_remove_device(dev.id)
                    break

    _sync_entities()
    entry.async_on_unload(store.add_listener(_sync_entities))


class VirtualIrButton(ButtonEntity):
    """Represents a single learned button on an exposed virtual IR remote."""

    _attr_has_entity_name = True

    def __init__(
        self,
        entry_id: str,
        store: IrRemoteStore,
        bridges: IrBridgeManager,
        remote: dict[str, Any],
        button: dict[str, Any],
        unique_id: str,
    ) -> None:
        self._entry_id = entry_id
        self._store = store
        self._bridges = bridges
        self._remote_id = remote["id"]
        self._button_id = button["id"]
        self._attr_unique_id = unique_id
        self._apply(remote, button)

    def _apply(self, remote: dict[str, Any], button: dict[str, Any]) -> None:
        self._remote = remote
        self._button = button
        self._attr_name = button.get("label") or self._button_id
        self._attr_icon = button.get("icon") or "mdi:remote"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, self._remote_id)},
            name=remote.get("name") or "IR Remote",
            manufacturer="RF Dashboard",
            model="Virtual IR Remote",
        )

    @callback
    def update_definition(
        self, remote: dict[str, Any], button: dict[str, Any]
    ) -> None:
        """Refresh button label/icon/signal when the remote is edited."""
        self._apply(remote, button)
        if self.hass is not None:
            self.async_write_ha_state()

    async def async_press(self) -> None:
        """Transmit this button's IR signal through the configured bridge."""
        remote = self._store.get_remote(self._remote_id) or self._remote
        button = next(
            (
                b
                for b in remote.get("buttons", [])
                if b.get("id") == self._button_id
            ),
            self._button,
        )
        signal = button.get("signal")
        if not signal:
            _LOGGER.warning(
                "Virtual IR button %s/%s has no learned signal",
                self._remote_id,
                self._button_id,
            )
            return
        await self._bridges.async_send(
            bridge_id=remote.get("bridge_id"),
            signal=signal,
            repeats=int(button.get("repeats", 1) or 1),
        )
        await self._store.async_record_sent(
            self._remote_id, self._button_id, button.get("label", self._button_id)
        )
