"""The RF Dashboard Home Assistant integration."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, Platform
from homeassistant.core import (
    CoreState,
    Event,
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
)
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.loader import async_get_integration

from .const import ASSET_BASE, CARD_RESOURCES, DEFAULT_LEARN_TIMEOUT, DOMAIN
from .ir_bridges import IrBridgeManager
from .ir_library import IrCodeLibrary
from .ir_store import IrRemoteStore
from .power_link import PowerLinkManager
from .websocket_api import async_register_websocket_api

_LOGGER = logging.getLogger(__name__)
_STATIC_KEY = f"{DOMAIN}_static_registered"
_WS_KEY = f"{DOMAIN}_ws_registered"
_SVC_KEY = f"{DOMAIN}_services_registered"

PLATFORMS: list[Platform] = [Platform.REMOTE, Platform.BUTTON]

SERVICE_SEND_IR_SCHEMA = vol.Schema(
    {
        vol.Required("remote_id"): cv.string,
        vol.Required("button_id"): cv.string,
        vol.Optional("bridge_id"): cv.string,
        vol.Optional("repeats"): vol.All(vol.Coerce(int), vol.Range(min=1, max=10)),
    }
)

SERVICE_LEARN_IR_SCHEMA = vol.Schema(
    {
        vol.Optional("bridge_id"): cv.string,
        vol.Optional("timeout", default=DEFAULT_LEARN_TIMEOUT): vol.All(
            vol.Coerce(int), vol.Range(min=5, max=60)
        ),
    }
)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up RF Dashboard from a config entry."""
    store = IrRemoteStore(hass)
    await store.async_load()
    bridges = IrBridgeManager(hass)
    library = IrCodeLibrary(hass)
    await library.async_setup()

    async def _send_button(remote: dict[str, Any], button: dict[str, Any]) -> None:
        await bridges.async_send(
            bridge_id=remote.get("bridge_id"),
            signal=button["signal"],
            repeats=int(button.get("repeats", 1) or 1),
        )
        await store.async_record_sent(
            remote["id"], button["id"], button.get("label", button["id"])
        )

    links = PowerLinkManager(hass, store, _send_button)

    hass.data[DOMAIN] = {
        "entry_id": entry.entry_id,
        "store": store,
        "bridges": bridges,
        "library": library,
        "links": links,
    }
    await links.async_setup()
    entry.async_on_unload(links.async_unload)

    async def _scheduled_library_check(_now: Any) -> None:
        schedule = library.auto_update
        if schedule == "manual":
            return
        status = await library.async_get_status()
        if not status.get("installed"):
            return
        min_age = timedelta(hours=23) if schedule == "daily" else timedelta(days=6, hours=23)
        now_utc = datetime.now(timezone.utc)
        needs_check = False
        for src in status.get("sources", []):
            last_str = src.get("last_checked")
            if not last_str:
                needs_check = True
                break
            try:
                last_dt = datetime.fromisoformat(last_str)
                if now_utc - last_dt >= min_age:
                    needs_check = True
                    break
            except ValueError:
                needs_check = True
                break
        if needs_check:
            try:
                await library.async_sync(force=False)
            except Exception as err:  # noqa: BLE001
                _LOGGER.debug("Scheduled IR library check skipped: %s", err)

    entry.async_on_unload(
        async_track_time_interval(hass, _scheduled_library_check, timedelta(hours=12))
    )

    if not hass.data.get(_WS_KEY):
        hass.data[_WS_KEY] = True
        async_register_websocket_api(hass)

    if not hass.data.get(_SVC_KEY):
        hass.data[_SVC_KEY] = True
        _async_register_services(hass)

    await _async_register_cards(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload an RF Dashboard config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    runtime = hass.data.get(DOMAIN)
    if runtime and "bridges" in runtime:
        runtime["bridges"].cancel_learn()
    if unload_ok:
        hass.data.pop(DOMAIN, None)
    return unload_ok


def _async_register_services(hass: HomeAssistant) -> None:
    """Register rf_dashboard.send_ir and rf_dashboard.learn_ir services."""

    async def _handle_send_ir(call: ServiceCall) -> None:
        runtime = hass.data.get(DOMAIN)
        if not runtime:
            raise HomeAssistantError("RF Dashboard is not loaded.")
        store: IrRemoteStore = runtime["store"]
        bridges: IrBridgeManager = runtime["bridges"]

        remote_id = call.data["remote_id"]
        button_id = call.data["button_id"]
        remote = store.get_remote(remote_id)
        if remote is None:
            raise HomeAssistantError(f"Virtual IR remote '{remote_id}' not found.")
        button = next(
            (b for b in remote.get("buttons", []) if b.get("id") == button_id), None
        )
        if button is None:
            raise HomeAssistantError(
                f"Button '{button_id}' not found on remote '{remote['name']}'."
            )
        signal = button.get("signal")
        if not signal:
            raise HomeAssistantError(
                f"Button '{button['label']}' has no learned IR signal."
            )

        bridge_id = call.data.get("bridge_id") or remote.get("bridge_id")
        repeats = int(call.data.get("repeats") or button.get("repeats") or 1)
        await bridges.async_send(bridge_id=bridge_id, signal=signal, repeats=repeats)
        await store.async_record_sent(
            remote_id, button_id, button.get("label", button_id)
        )

    async def _handle_learn_ir(call: ServiceCall) -> ServiceResponse:
        runtime = hass.data.get(DOMAIN)
        if not runtime:
            raise HomeAssistantError("RF Dashboard is not loaded.")
        bridges: IrBridgeManager = runtime["bridges"]
        signal = await bridges.async_learn(
            bridge_id=call.data.get("bridge_id"),
            timeout=call.data["timeout"],
        )
        return {"signal": signal}

    hass.services.async_register(
        DOMAIN, "send_ir", _handle_send_ir, schema=SERVICE_SEND_IR_SCHEMA
    )
    hass.services.async_register(
        DOMAIN,
        "learn_ir",
        _handle_learn_ir,
        schema=SERVICE_LEARN_IR_SCHEMA,
        supports_response=SupportsResponse.ONLY,
    )


async def _async_register_cards(hass: HomeAssistant) -> None:
    """Serve bundled frontend cards and register Lovelace storage resources."""
    if not hass.data.get(_STATIC_KEY):
        hass.data[_STATIC_KEY] = True
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    ASSET_BASE,
                    str(Path(__file__).parent / "www"),
                    cache_headers=False,
                )
            ]
        )

    if hass.state is CoreState.running:
        await _async_add_resources(hass)
    else:

        async def _on_started(_event: Event[Any]) -> None:
            await _async_add_resources(hass)

        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _on_started)


async def _async_add_resources(hass: HomeAssistant, retries: int = 12) -> None:
    """Register or update Lovelace module resources for the IR cards."""
    lovelace = hass.data.get("lovelace")
    resources = getattr(lovelace, "resources", None)
    mode = getattr(lovelace, "resource_mode", None) or getattr(lovelace, "mode", None)
    if resources is None or mode != "storage":
        _LOGGER.info(
            "Lovelace not in storage mode (mode=%s); add %s manually",
            mode,
            ", ".join(CARD_RESOURCES),
        )
        return

    if not resources.loaded:
        if retries <= 0:
            _LOGGER.warning("Lovelace resources never loaded; skipping registration")
            return

        async def _retry(_now: Any) -> None:
            await _async_add_resources(hass, retries - 1)

        async_call_later(hass, 5, _retry)
        return

    try:
        integration = await async_get_integration(hass, DOMAIN)
        version = integration.version
        existing_items = list(resources.async_items())
        for base_url in CARD_RESOURCES:
            target_url = f"{base_url}?v={version}"
            existing = next(
                (
                    item
                    for item in existing_items
                    if item.get("url", "").split("?")[0] == base_url
                ),
                None,
            )
            if existing is None:
                await resources.async_create_item(
                    {"res_type": "module", "url": target_url}
                )
            elif existing.get("url") != target_url:
                await resources.async_update_item(
                    existing["id"], {"res_type": "module", "url": target_url}
                )
    except Exception as err:  # noqa: BLE001
        _LOGGER.warning("Could not register RF Dashboard Lovelace resources: %s", err)
