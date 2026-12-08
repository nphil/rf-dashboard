"""WebSocket API for RF Dashboard IR management."""

from __future__ import annotations

import asyncio
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import area_registry as ar, entity_registry as er

from .const import (
    ACCENT_SWATCHES,
    BUILT_IN_PRESETS,
    DEFAULT_LEARN_TIMEOUT,
    DEVICE_TYPES,
    DOMAIN,
)
from .ir_bridges import IrBridgeManager, discover_bridges
from .ir_library import IrCodeLibrary
from .ir_store import IrRemoteStore


def _get_runtime(hass: HomeAssistant) -> tuple[IrRemoteStore, IrBridgeManager]:
    runtime = hass.data.get(DOMAIN)
    if not runtime or "store" not in runtime or "bridges" not in runtime:
        raise HomeAssistantError("RF Dashboard integration is not loaded.")
    return runtime["store"], runtime["bridges"]


def _get_library(hass: HomeAssistant) -> IrCodeLibrary:
    runtime = hass.data.get(DOMAIN)
    if not runtime or "library" not in runtime:
        raise HomeAssistantError("RF Dashboard IR library is not loaded.")
    return runtime["library"]


def async_register_websocket_api(hass: HomeAssistant) -> None:
    """Register all RF Dashboard WebSocket commands."""
    websocket_api.async_register_command(hass, ws_ir_list)
    websocket_api.async_register_command(hass, ws_ir_subscribe)
    websocket_api.async_register_command(hass, ws_ir_learn)
    websocket_api.async_register_command(hass, ws_ir_learn_cancel)
    websocket_api.async_register_command(hass, ws_ir_send)
    websocket_api.async_register_command(hass, ws_ir_remote_save)
    websocket_api.async_register_command(hass, ws_ir_remote_delete)
    websocket_api.async_register_command(hass, ws_ir_remote_duplicate)
    websocket_api.async_register_command(hass, ws_ir_remote_reorder)
    websocket_api.async_register_command(hass, ws_ir_library_status)
    websocket_api.async_register_command(hass, ws_ir_library_sync)
    websocket_api.async_register_command(hass, ws_ir_library_settings)
    websocket_api.async_register_command(hass, ws_ir_library_browse)
    websocket_api.async_register_command(hass, ws_ir_library_device)
    websocket_api.async_register_command(hass, ws_ir_library_upload)
    websocket_api.async_register_command(hass, ws_ir_library_delete_custom)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/list",
    }
)
@callback
def ws_ir_list(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return discovered IR bridges, saved virtual remotes, and presets."""
    try:
        store, _ = _get_runtime(hass)
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "not_loaded", str(err))
        return

    bridges = [b.to_dict(hass) for b in discover_bridges(hass)]
    area_reg = ar.async_get(hass)
    areas = sorted(
        (a.name for a in area_reg.async_list_areas() if a.name),
        key=str.lower,
    )
    ent_reg = er.async_get(hass)
    remotes = store.list_remotes()
    for rem in remotes:
        uid = f"{DOMAIN}_remote_{rem['id']}"
        eid = ent_reg.async_get_entity_id("remote", DOMAIN, uid)
        if eid:
            rem["entity_id"] = eid
    connection.send_result(
        msg["id"],
        {
            "bridges": bridges,
            "remotes": remotes,
            "areas": areas,
            "presets": BUILT_IN_PRESETS,
            "device_types": DEVICE_TYPES,
            "accents": ACCENT_SWATCHES,
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/subscribe",
    }
)
@callback
def ws_ir_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Subscribe to virtual remote store updates across browsers."""
    try:
        store, _ = _get_runtime(hass)
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "not_loaded", str(err))
        return

    @callback
    def _on_update() -> None:
        ent_reg = er.async_get(hass)
        remotes = store.list_remotes()
        for rem in remotes:
            uid = f"{DOMAIN}_remote_{rem['id']}"
            eid = ent_reg.async_get_entity_id("remote", DOMAIN, uid)
            if eid:
                rem["entity_id"] = eid
        connection.send_message(
            websocket_api.event_message(
                msg["id"],
                {
                    "bridges": [b.to_dict(hass) for b in discover_bridges(hass)],
                    "remotes": remotes,
                },
            )
        )

    unsub = store.add_listener(_on_update)
    connection.subscriptions[msg["id"]] = unsub
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/learn",
        vol.Optional("bridge_id"): vol.Any(str, None),
        vol.Optional("timeout", default=DEFAULT_LEARN_TIMEOUT): vol.All(
            vol.Coerce(int), vol.Range(min=5, max=60)
        ),
        vol.Optional("remote_device"): vol.Any(str, None),
        vol.Optional("remote_command"): vol.Any(str, None),
    }
)
@websocket_api.async_response
async def ws_ir_learn(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Trigger learn mode on an IR bridge and wait for a signal."""
    try:
        _, bridges = _get_runtime(hass)
        signal = await bridges.async_learn(
            bridge_id=msg.get("bridge_id"),
            timeout=msg["timeout"],
            remote_device=msg.get("remote_device"),
            remote_command=msg.get("remote_command"),
        )
    except asyncio.CancelledError:
        connection.send_error(msg["id"], "cancelled", "IR learning was cancelled.")
        return
    except (HomeAssistantError, ValueError) as err:
        connection.send_error(msg["id"], "learn_failed", str(err))
        return

    connection.send_result(msg["id"], {"signal": signal})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/learn_cancel",
        vol.Optional("bridge_id"): vol.Any(str, None),
    }
)
@callback
def ws_ir_learn_cancel(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Cancel an active IR learn request."""
    try:
        _, bridges = _get_runtime(hass)
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "not_loaded", str(err))
        return

    cancelled = bridges.cancel_learn(msg.get("bridge_id"))
    connection.send_result(msg["id"], {"cancelled": cancelled})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/send",
        vol.Optional("remote_id"): vol.Any(str, None),
        vol.Optional("button_id"): vol.Any(str, None),
        vol.Optional("bridge_id"): vol.Any(str, None),
        vol.Optional("signal"): vol.Any(dict, None),
        vol.Optional("repeats", default=1): vol.All(
            vol.Coerce(int), vol.Range(min=1, max=10)
        ),
    }
)
@websocket_api.async_response
async def ws_ir_send(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Send either a saved remote button or an unsaved test signal."""
    try:
        store, bridges = _get_runtime(hass)
        signal = msg.get("signal")
        bridge_id = msg.get("bridge_id")
        repeats = msg["repeats"]
        remote_id = msg.get("remote_id")
        button_id = msg.get("button_id")
        button_label = ""

        if signal is None:
            if not remote_id or not button_id:
                raise HomeAssistantError(
                    "Provide either signal or both remote_id and button_id."
                )
            remote = store.get_remote(remote_id)
            if remote is None:
                raise HomeAssistantError(f"Remote '{remote_id}' was not found.")
            button = next(
                (b for b in remote.get("buttons", []) if b.get("id") == button_id),
                None,
            )
            if button is None:
                raise HomeAssistantError(
                    f"Button '{button_id}' was not found on {remote['name']}."
                )
            signal = button.get("signal")
            if not signal:
                raise HomeAssistantError(
                    f"'{button['label']}' does not have a learned IR code yet."
                )
            bridge_id = bridge_id or remote.get("bridge_id")
            repeats = int(button.get("repeats", repeats) or repeats)
            button_label = button.get("label", button_id)

        result = await bridges.async_send(
            bridge_id=bridge_id, signal=signal, repeats=repeats
        )
        if remote_id and button_id:
            await store.async_record_sent(
                remote_id, button_id, button_label or button_id
            )
    except (HomeAssistantError, ValueError) as err:
        connection.send_error(msg["id"], "send_failed", str(err))
        return

    connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/remote/save",
        vol.Required("remote"): dict,
    }
)
@websocket_api.async_response
async def ws_ir_remote_save(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Create or update a virtual IR remote."""
    try:
        store, _ = _get_runtime(hass)
        remote = await store.async_save_remote(msg["remote"])
    except (HomeAssistantError, ValueError) as err:
        connection.send_error(msg["id"], "save_failed", str(err))
        return

    connection.send_result(msg["id"], {"remote": remote})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/remote/delete",
        vol.Required("remote_id"): str,
    }
)
@websocket_api.async_response
async def ws_ir_remote_delete(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Delete a virtual IR remote."""
    try:
        store, _ = _get_runtime(hass)
        deleted = await store.async_delete_remote(msg["remote_id"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "delete_failed", str(err))
        return

    connection.send_result(msg["id"], {"deleted": deleted})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/remote/duplicate",
        vol.Required("remote_id"): str,
        vol.Optional("name"): vol.Any(str, None),
    }
)
@websocket_api.async_response
async def ws_ir_remote_duplicate(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Duplicate a virtual IR remote."""
    try:
        store, _ = _get_runtime(hass)
        remote = await store.async_duplicate_remote(
            msg["remote_id"], new_name=msg.get("name")
        )
    except (HomeAssistantError, KeyError, ValueError) as err:
        connection.send_error(msg["id"], "duplicate_failed", str(err))
        return

    connection.send_result(msg["id"], {"remote": remote})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/remote/reorder",
        vol.Required("remote_ids"): [str],
    }
)
@websocket_api.async_response
async def ws_ir_remote_reorder(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Reorder virtual remotes in the IR tab."""
    try:
        store, _ = _get_runtime(hass)
        remotes = await store.async_reorder(msg["remote_ids"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "reorder_failed", str(err))
        return

    connection.send_result(msg["id"], {"remotes": remotes})


@websocket_api.websocket_command({vol.Required("type"): "rf_dashboard/ir/library/status"})
@websocket_api.async_response
async def ws_ir_library_status(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return local IR database status, counts, and sync schedule."""
    try:
        lib = _get_library(hass)
        status = await lib.async_get_status()
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "library_error", str(err))
        return
    connection.send_result(msg["id"], status)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/library/sync",
        vol.Optional("force", default=False): bool,
        vol.Optional("source_id"): vol.Any(str, None),
    }
)
@websocket_api.async_response
async def ws_ir_library_sync(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Download or check updates for Flipper-IRDB and SmartIR."""
    try:
        lib = _get_library(hass)
        status = await lib.async_sync(force=msg["force"], source_id=msg.get("source_id"))
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "sync_failed", str(err))
        return
    connection.send_result(msg["id"], status)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/library/settings",
        vol.Required("auto_update"): vol.In(["daily", "weekly", "manual"]),
    }
)
@websocket_api.async_response
async def ws_ir_library_settings(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Update auto-update schedule for the local IR database."""
    try:
        lib = _get_library(hass)
        settings = await lib.async_set_settings(msg["auto_update"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "settings_failed", str(err))
        return
    connection.send_result(msg["id"], settings)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/library/browse",
        vol.Optional("device_type"): vol.Any(str, None),
        vol.Optional("brand"): vol.Any(str, None),
        vol.Optional("query"): vol.Any(str, None),
        vol.Optional("source"): vol.Any(str, None),
        vol.Optional("limit", default=40): vol.All(vol.Coerce(int), vol.Range(min=1, max=100)),
        vol.Optional("offset", default=0): vol.All(vol.Coerce(int), vol.Range(min=0, max=50000)),
    }
)
@websocket_api.async_response
async def ws_ir_library_browse(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Faceted search across local IR library by device type, brand, and query."""
    try:
        lib = _get_library(hass)
        res = await lib.async_browse(
            device_type=msg.get("device_type"),
            brand=msg.get("brand"),
            query=msg.get("query"),
            source=msg.get("source"),
            limit=msg["limit"],
            offset=msg["offset"],
        )
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "browse_failed", str(err))
        return
    connection.send_result(msg["id"], res)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/library/device",
        vol.Required("device_id"): str,
    }
)
@websocket_api.async_response
async def ws_ir_library_device(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return full buttons and IR signals for a library device."""
    try:
        lib = _get_library(hass)
        dev = await lib.async_get_device(msg["device_id"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "not_found", str(err))
        return
    connection.send_result(msg["id"], {"device": dev})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/library/upload",
        vol.Optional("brand", default=""): str,
        vol.Optional("model", default=""): str,
        vol.Optional("device_type", default="custom"): str,
        vol.Optional("filename", default="custom.ir"): str,
        vol.Required("content"): str,
    }
)
@websocket_api.async_response
async def ws_ir_library_upload(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Upload a custom Flipper .ir or SmartIR/RF-Dashboard .json file into local DB."""
    try:
        lib = _get_library(hass)
        res = await lib.async_upload_custom(
            brand=msg["brand"],
            model=msg["model"],
            device_type=msg["device_type"],
            filename=msg["filename"],
            content=msg["content"],
        )
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "upload_failed", str(err))
        return
    connection.send_result(msg["id"], {"device": res})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "rf_dashboard/ir/library/delete_custom",
        vol.Required("device_id"): str,
    }
)
@websocket_api.async_response
async def ws_ir_library_delete_custom(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Delete a user-uploaded custom IR library entry."""
    try:
        lib = _get_library(hass)
        deleted = await lib.async_delete_custom(msg["device_id"])
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "delete_failed", str(err))
        return
    connection.send_result(msg["id"], {"deleted": deleted})
