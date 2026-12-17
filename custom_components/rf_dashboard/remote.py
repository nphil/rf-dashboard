"""Native Home Assistant remote entities for deployed virtual IR remotes."""

from __future__ import annotations

import asyncio
from collections.abc import Iterable
import logging
import re
from typing import Any

from homeassistant.components.remote import (
    ATTR_DELAY_SECS,
    ATTR_NUM_REPEATS,
    DEFAULT_DELAY_SECS,
    DEFAULT_NUM_REPEATS,
    RemoteEntity,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
)
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DEVICE_TYPES, DOMAIN
from .ir_bridges import IrBridgeManager
from .ir_store import IrRemoteStore
from .power_link import PowerLink, PowerLinkManager, find_power_button

_LOGGER = logging.getLogger(__name__)
_DEVICE_TYPE_NAMES = {d["id"]: d["name"] for d in DEVICE_TYPES}


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(text or "").strip().lower()).strip("_")


def _get_device(
    dev_reg: dr.DeviceRegistry, remote_id: str, entry_id: str
) -> dr.DeviceEntry | None:
    """Look up a virtual remote's HA device without deprecated calls on HA 2026.12+."""
    if hasattr(dev_reg, "async_get_device_by_identifier"):
        return dev_reg.async_get_device_by_identifier((DOMAIN, remote_id), entry_id)
    return dev_reg.async_get_device(identifiers={(DOMAIN, remote_id)})


def _find_area_id(hass: HomeAssistant, area_name: str | None) -> str | None:
    if not area_name or not area_name.strip():
        return None
    target = area_name.strip().lower()
    area_reg = ar.async_get(hass)
    for area in area_reg.async_list_areas():
        if area.name.strip().lower() == target or area.id.lower() == target:
            return area.id
    return None


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up native remote.* entities and HA Devices for deployed virtual IR remotes."""
    runtime = hass.data[DOMAIN]
    store: IrRemoteStore = runtime["store"]
    bridges: IrBridgeManager = runtime["bridges"]
    links: PowerLinkManager | None = runtime.get("links")

    active_entities: dict[str, VirtualIrRemote] = {}

    @callback
    def _sync_remotes() -> None:
        desired: dict[str, dict[str, Any]] = {}
        for remote in store.list_remotes():
            if not remote.get("deployed"):
                continue
            desired[remote["id"]] = remote

        to_add: list[VirtualIrRemote] = []
        dev_reg = dr.async_get(hass)

        for remote_id, remote in desired.items():
            if remote_id in active_entities:
                active_entities[remote_id].update_definition(remote)
                # Keep HA Device name & area synced when edited
                dev = _get_device(dev_reg, remote_id, entry.entry_id)
                if dev is not None:
                    updates: dict[str, Any] = {}
                    if dev.name != remote.get("name"):
                        updates["name"] = remote.get("name")
                    matched_area = _find_area_id(hass, remote.get("area"))
                    if matched_area and dev.area_id != matched_area:
                        updates["area_id"] = matched_area
                    if updates:
                        dev_reg.async_update_device(dev.id, **updates)
            else:
                ent = VirtualIrRemote(entry.entry_id, store, bridges, remote, links)
                active_entities[remote_id] = ent
                to_add.append(ent)

        if to_add:
            async_add_entities(to_add)

        # Cleanly remove remote entities & virtual devices when deleted or un-deployed
        ent_reg = er.async_get(hass)
        stale_ids = [rid for rid in active_entities if rid not in desired]
        for rid in stale_ids:
            ent = active_entities.pop(rid)
            if ent.entity_id and (reg_entry := ent_reg.async_get(ent.entity_id)):
                ent_reg.async_remove(reg_entry.entity_id)
            else:
                hass.async_create_task(ent.async_remove())

        for dev in dr.async_entries_for_config_entry(dev_reg, entry.entry_id):
            for dom, ident in dev.identifiers:
                if dom == DOMAIN and ident not in desired:
                    dev_reg.async_remove_device(dev.id)
                    break

    _sync_remotes()
    entry.async_on_unload(store.add_listener(_sync_remotes))


class VirtualIrRemote(RemoteEntity):
    """Native Home Assistant remote.* entity backed by an RF Dashboard virtual IR remote.

    With a smart plug linked, on/off comes from the plug's power reading (not assumed),
    turning off can cut the plug, and the heat level and mode are exposed as attributes.
    """

    _attr_has_entity_name = True
    _attr_name = None

    def __init__(
        self,
        entry_id: str,
        store: IrRemoteStore,
        bridges: IrBridgeManager,
        remote: dict[str, Any],
        links: PowerLinkManager | None = None,
    ) -> None:
        self._entry_id = entry_id
        self._store = store
        self._bridges = bridges
        self._links = links
        self._remote_id = remote["id"]
        self._attr_unique_id = f"{DOMAIN}_remote_{self._remote_id}"
        self._attr_is_on = False
        self._apply(remote)

    @property
    def _link(self) -> PowerLink | None:
        return self._links.get(self._remote_id) if self._links else None

    @property
    def assumed_state(self) -> bool:
        """Only a remote without a measuring plug has to guess its state."""
        return self._link is None

    @property
    def is_on(self) -> bool | None:
        link = self._link
        if link is not None and link.model.on is not None:
            return link.model.on
        return self._attr_is_on

    def _apply(self, remote: dict[str, Any]) -> None:
        self._remote = remote
        self._attr_icon = remote.get("icon") or "mdi:remote"
        dtype_name = _DEVICE_TYPE_NAMES.get(
            remote.get("device_type", "custom"), "Virtual IR Remote"
        )
        area_name = (remote.get("area") or "").strip() or None
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, self._remote_id)},
            name=remote.get("name") or "IR Remote",
            manufacturer="RF Dashboard",
            model=dtype_name,
            suggested_area=area_name,
        )

    async def async_added_to_hass(self) -> None:
        """Ensure device area matches any existing HA area on first registration."""
        await super().async_added_to_hass()
        if self._links is not None:
            self.async_on_remove(
                self._links.add_listener(self._remote_id, self.async_write_ha_state)
            )
        matched_area = _find_area_id(self.hass, self._remote.get("area"))
        if matched_area:
            dev_reg = dr.async_get(self.hass)
            dev = _get_device(dev_reg, self._remote_id, self._entry_id)
            if dev is not None and dev.area_id != matched_area:
                dev_reg.async_update_device(dev.id, area_id=matched_area)

    @callback
    def update_definition(self, remote: dict[str, Any]) -> None:
        """Refresh entity metadata when remote config changes."""
        self._apply(remote)
        if self.hass is not None:
            self.async_write_ha_state()

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Expose available learned commands and metadata."""
        remote = self._store.get_remote(self._remote_id) or self._remote
        learned = [
            b.get("label") or b.get("id")
            for b in remote.get("buttons", [])
            if b.get("kind") != "divider" and b.get("signal")
        ]
        last = remote.get("last_sent") or {}
        attrs: dict[str, Any] = {
            "remote_id": self._remote_id,
            "bridge_id": remote.get("bridge_id") or None,
            "device_type": remote.get("device_type") or "custom",
            "commands": learned,
            "last_command": last.get("label"),
            "last_sent_at": last.get("at"),
        }
        if (link := self._link) is not None:
            snap = link.model.snapshot()
            attrs.update(
                {
                    "plug_entity_id": link.switch_entity_id,
                    "plug": snap["plug"],
                    "power_state": snap["state"],
                    "heat_level": snap["level_label"],
                    "heat_mode": snap["mode"],
                    "state_confirmed": snap["confirmed"],
                }
            )
        return attrs

    def _resolve_button(
        self, remote: dict[str, Any], command_name: str
    ) -> dict[str, Any] | None:
        raw = str(command_name or "").strip().lower()
        slug = _slug(raw)
        buttons = [
            b for b in remote.get("buttons", []) if b.get("kind") != "divider"
        ]
        # Exact id or label match first
        for b in buttons:
            if (b.get("id") or "").lower() == raw or (b.get("label") or "").strip().lower() == raw:
                return b
        # Slug match fallback (e.g. "heat_up" matches "Heat up")
        for b in buttons:
            if _slug(b.get("id") or "") == slug or _slug(b.get("label") or "") == slug:
                return b
        return None

    async def _transmit_button(
        self,
        remote: dict[str, Any],
        button: dict[str, Any],
        repeats: int = 1,
        delay_ms: int = 150,
    ) -> None:
        signal = button.get("signal")
        if not signal:
            raise HomeAssistantError(
                f"Button '{button.get('label')}' on {remote['name']} has no learned IR signal."
            )
        await self._bridges.async_send(
            bridge_id=remote.get("bridge_id"),
            signal=signal,
            repeats=repeats,
            delay_ms=delay_ms,
        )
        await self._store.async_record_sent(
            self._remote_id, button["id"], button.get("label", button["id"])
        )

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Switch on: restore plug power if needed, then send Power / On."""
        if (link := self._link) is not None:
            await link.async_turn_on()
            self.async_write_ha_state()
            return
        remote = self._store.get_remote(self._remote_id) or self._remote
        btn = find_power_button(remote, "on")
        if btn is None:
            raise HomeAssistantError(
                f"{remote['name']} does not have a learned Power or On button."
            )
        await self._transmit_button(remote, btn, repeats=int(btn.get("repeats", 1) or 1))
        self._attr_is_on = True
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Switch off: send Power / Off, and cut the plug when one is linked."""
        if (link := self._link) is not None:
            await link.async_turn_off()
            self.async_write_ha_state()
            return
        remote = self._store.get_remote(self._remote_id) or self._remote
        btn = find_power_button(remote, "off")
        if btn is None:
            raise HomeAssistantError(
                f"{remote['name']} does not have a learned Power or Off button."
            )
        await self._transmit_button(remote, btn, repeats=int(btn.get("repeats", 1) or 1))
        self._attr_is_on = False
        self.async_write_ha_state()

    async def async_toggle(self, **kwargs: Any) -> None:
        """Toggle power."""
        if self.is_on:
            await self.async_turn_off(**kwargs)
        else:
            await self.async_turn_on(**kwargs)

    async def async_send_command(self, command: Iterable[str], **kwargs: Any) -> None:
        """Send one or more named IR commands from this virtual remote."""
        remote = self._store.get_remote(self._remote_id) or self._remote
        num_repeats = max(
            1, min(10, int(kwargs.get(ATTR_NUM_REPEATS, DEFAULT_NUM_REPEATS) or 1))
        )
        delay_secs = float(kwargs.get(ATTR_DELAY_SECS, DEFAULT_DELAY_SECS) or 0.4)
        delay_ms = max(50, int(round(delay_secs * 1000)))

        cmd_list = [command] if isinstance(command, str) else list(command)
        for idx, cmd_name in enumerate(cmd_list):
            btn = self._resolve_button(remote, cmd_name)
            if btn is None:
                available = ", ".join(
                    b.get("label") or b.get("id")
                    for b in remote.get("buttons", [])
                    if b.get("kind") != "divider" and b.get("signal")
                )
                raise HomeAssistantError(
                    f"Command '{cmd_name}' not found on {remote['name']}. "
                    f"Available commands: {available or 'none'}."
                )
            btn_repeats = max(num_repeats, int(btn.get("repeats", 1) or 1))
            await self._transmit_button(remote, btn, repeats=btn_repeats, delay_ms=delay_ms)
            if idx + 1 < len(cmd_list):
                await asyncio.sleep(max(0.05, delay_secs))
        self.async_write_ha_state()
