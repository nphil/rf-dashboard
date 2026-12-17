"""Persistent storage for virtual IR remotes."""

from __future__ import annotations

from collections.abc import Callable
from copy import deepcopy
from datetime import datetime, timezone
import secrets
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import (
    DEFAULT_MODULATION_HZ,
    DEVICE_TYPES,
    EVENT_REMOTES_UPDATED,
    MAX_IMAGE_DATA_URL_LEN,
    MAX_REPEATS,
    STORAGE_KEY,
    STORAGE_VERSION,
)

VALID_CHASSIS = {"handset", "curved", "compact", "grid"}
VALID_TONES = {"default", "accent", "warm", "cool", "muted", "danger"}
VALID_KINDS = {"button", "divider"}
VALID_VISUAL_MODES = {"svg", "image", "none"}
VALID_IMAGE_FITS = {"contain", "cover"}
VALID_DEVICE_TYPES = {d["id"] for d in DEVICE_TYPES}
_CATEGORY_TO_DEVICE_TYPE = {
    "heater": "oil_heater",
    "fan": "tower_fan",
    "climate": "ac",
    "media": "tv",
    "audio": "soundbar",
    "light": "led_strip",
    "custom": "custom",
}


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _new_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(4)}"


def _clean_str(value: Any, max_len: int = 80, default: str = "") -> str:
    if value is None:
        return default
    text = str(value).strip()
    if len(text) > max_len:
        text = text[:max_len]
    return text


def _normalize_signal(raw: Any) -> dict[str, Any] | None:
    """Validate and normalize a button's IR signal payload."""
    if not isinstance(raw, dict):
        return None

    code = _clean_str(raw.get("code"), max_len=2048)
    pronto = _clean_str(raw.get("pronto"), max_len=4096)
    remote_device = _clean_str(raw.get("remote_device"), max_len=120)
    remote_command = _clean_str(raw.get("remote_command"), max_len=120)

    timings: list[int] | None = None
    raw_timings = raw.get("timings")
    if isinstance(raw_timings, list) and raw_timings:
        parsed: list[int] = []
        for item in raw_timings:
            try:
                val = int(round(float(item)))
            except (TypeError, ValueError):
                continue
            if val != 0:
                parsed.append(val)
        if parsed:
            if all(v > 0 for v in parsed):
                parsed = [v if idx % 2 == 0 else -v for idx, v in enumerate(parsed)]
            timings = parsed

    if not (code or timings or pronto or remote_command):
        return None

    modulation = DEFAULT_MODULATION_HZ
    if raw.get("modulation") is not None:
        try:
            mod_val = int(raw["modulation"])
            if 10000 <= mod_val <= 100000:
                modulation = mod_val
        except (TypeError, ValueError):
            pass

    fmt = _clean_str(raw.get("format"), max_len=32)
    if not fmt:
        if code and timings:
            fmt = "tuya_hybrid"
        elif code:
            fmt = "tuya_b64"
        elif timings:
            fmt = "raw_timings"
        elif pronto:
            fmt = "pronto"
        else:
            fmt = "remote_command"

    result: dict[str, Any] = {
        "format": fmt,
        "modulation": modulation,
        "captured_at": _clean_str(raw.get("captured_at"), max_len=40) or _utc_now(),
    }
    if code:
        result["code"] = code
    if timings:
        result["timings"] = timings
    if pronto:
        result["pronto"] = pronto
    if remote_device:
        result["remote_device"] = remote_device
    if remote_command:
        result["remote_command"] = remote_command
    if raw.get("bridge_id"):
        result["bridge_id"] = _clean_str(raw.get("bridge_id"), max_len=120)
    return result


def _normalize_button(raw: dict[str, Any], index: int) -> dict[str, Any]:
    kind = _clean_str(raw.get("kind"), max_len=16, default="button")
    if kind not in VALID_KINDS:
        kind = "button"

    btn_id = _clean_str(raw.get("id"), max_len=64) or _new_id("btn")
    label = _clean_str(raw.get("label"), max_len=48) or (
        "Section" if kind == "divider" else f"Button {index + 1}"
    )

    if kind == "divider":
        return {
            "id": btn_id,
            "kind": "divider",
            "label": label,
            "span": 3,
        }

    try:
        span = int(raw.get("span", 1))
    except (TypeError, ValueError):
        span = 1
    span = max(1, min(3, span))

    tone = _clean_str(raw.get("tone"), max_len=16, default="default")
    if tone not in VALID_TONES:
        tone = "default"

    try:
        repeats = int(raw.get("repeats", 1))
    except (TypeError, ValueError):
        repeats = 1
    repeats = max(1, min(MAX_REPEATS, repeats))

    icon = _clean_str(raw.get("icon"), max_len=64, default="mdi:gesture-tap-button")
    if icon and not icon.startswith("mdi:"):
        icon = "mdi:gesture-tap-button"

    button: dict[str, Any] = {
        "id": btn_id,
        "kind": "button",
        "label": label,
        "sublabel": _clean_str(raw.get("sublabel"), max_len=48),
        "icon": icon or "mdi:gesture-tap-button",
        "span": span,
        "tone": tone,
        "repeats": repeats,
        "signal": _normalize_signal(raw.get("signal")),
    }
    return button


def normalize_remote(
    raw: dict[str, Any], existing: dict[str, Any] | None = None, default_order: int = 0
) -> dict[str, Any]:
    """Validate and normalize a virtual remote definition."""
    now = _utc_now()
    remote_id = (
        (existing or {}).get("id")
        or _clean_str(raw.get("id"), max_len=64)
        or _new_id("rem")
    )
    name = _clean_str(raw.get("name"), max_len=64)
    if not name:
        raise ValueError("Remote name is required.")

    chassis = _clean_str(raw.get("chassis"), max_len=16, default="handset")
    if chassis not in VALID_CHASSIS:
        chassis = "handset"

    try:
        columns = int(raw.get("columns", 2))
    except (TypeError, ValueError):
        columns = 2
    columns = 3 if columns >= 3 else 2

    accent = _clean_str(raw.get("accent"), max_len=24, default="#E87B35")
    if not accent.startswith("#") or len(accent) not in (4, 7):
        accent = "#E87B35"

    icon = _clean_str(raw.get("icon"), max_len=64, default="mdi:remote")
    if not icon.startswith("mdi:"):
        icon = "mdi:remote"

    raw_buttons = raw.get("buttons")
    if not isinstance(raw_buttons, list):
        raw_buttons = (existing or {}).get("buttons", [])

    seen_ids: set[str] = set()
    buttons: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_buttons):
        if not isinstance(item, dict):
            continue
        btn = _normalize_button(item, idx)
        while btn["id"] in seen_ids:
            btn["id"] = _new_id("btn")
        seen_ids.add(btn["id"])
        buttons.append(btn)

    order = (existing or {}).get("order", default_order)
    if "order" in raw:
        try:
            order = int(raw["order"])
        except (TypeError, ValueError):
            pass

    category = _clean_str(raw.get("category"), max_len=32, default="custom")
    raw_device_type = _clean_str(
        raw.get("device_type"),
        max_len=32,
        default=(existing or {}).get("device_type")
        or _CATEGORY_TO_DEVICE_TYPE.get(category, "custom"),
    )
    device_type = raw_device_type if raw_device_type in VALID_DEVICE_TYPES else "custom"

    visual_mode = _clean_str(
        raw.get("visual_mode"),
        max_len=16,
        default=(existing or {}).get("visual_mode", "svg"),
    )
    if visual_mode not in VALID_VISUAL_MODES:
        visual_mode = "svg"

    image_fit = _clean_str(
        raw.get("image_fit"),
        max_len=16,
        default=(existing or {}).get("image_fit", "contain"),
    )
    if image_fit not in VALID_IMAGE_FITS:
        image_fit = "contain"

    custom_image_raw = raw.get(
        "custom_image", (existing or {}).get("custom_image", "")
    )
    custom_image = ""
    if isinstance(custom_image_raw, str):
        candidate = custom_image_raw.strip()
        if (
            candidate.startswith(
                ("data:image/webp;base64,", "data:image/png;base64,", "data:image/jpeg;base64,")
            )
            and len(candidate) <= MAX_IMAGE_DATA_URL_LEN
        ):
            custom_image = candidate

    if visual_mode == "image" and not custom_image:
        visual_mode = "svg"

    plug_raw = raw.get("plug_entity_id", (existing or {}).get("plug_entity_id", ""))
    plug_entity_id = _clean_str(plug_raw, max_len=255)
    if not plug_entity_id.startswith("switch."):
        plug_entity_id = ""

    return {
        "id": remote_id,
        "name": name,
        "area": _clean_str(raw.get("area"), max_len=64),
        "category": category,
        "device_type": device_type,
        "visual_mode": visual_mode,
        "custom_image": custom_image,
        "image_fit": image_fit,
        "icon": icon,
        "accent": accent,
        "chassis": chassis,
        "columns": columns,
        "bridge_id": _clean_str(raw.get("bridge_id"), max_len=128),
        "deployed": bool(raw.get("deployed", (existing or {}).get("deployed", True))),
        "expose_entities": bool(
            raw.get("expose_entities", (existing or {}).get("expose_entities", False))
        ),
        "show_bridge_sensors": bool(
            raw.get(
                "show_bridge_sensors",
                (existing or {}).get("show_bridge_sensors", True),
            )
        ),
        "plug_entity_id": plug_entity_id,
        "plug_cuts_power": bool(
            raw.get("plug_cuts_power", (existing or {}).get("plug_cuts_power", True))
        ),
        "order": order,
        "created_at": (existing or {}).get("created_at", now),
        "updated_at": now,
        "last_sent": (existing or {}).get("last_sent"),
        "buttons": buttons,
    }


class IrRemoteStore:
    """Manages persistent storage of virtual IR remotes."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, STORAGE_KEY
        )
        self._remotes: dict[str, dict[str, Any]] = {}
        self._listeners: list[Callable[[], None]] = []
        self._sent_listeners: list[Callable[[str, str, str], None]] = []

    async def async_load(self) -> None:
        """Load remotes from HA storage."""
        data = await self._store.async_load()
        self._remotes = {}
        if isinstance(data, dict) and isinstance(data.get("remotes"), list):
            for idx, item in enumerate(data["remotes"]):
                if not isinstance(item, dict):
                    continue
                try:
                    remote = normalize_remote(item, default_order=idx)
                except ValueError:
                    continue
                self._remotes[remote["id"]] = remote

    def _serialize_store(self) -> dict[str, Any]:
        return {"remotes": self.list_remotes()}

    async def _async_persist(self) -> None:
        await self._store.async_save(self._serialize_store())
        self._hass.bus.async_fire(EVENT_REMOTES_UPDATED)
        for listener in list(self._listeners):
            listener()

    def add_listener(self, callback: Callable[[], None]) -> Callable[[], None]:
        """Register a listener invoked whenever remotes change."""
        self._listeners.append(callback)

        def _remove() -> None:
            if callback in self._listeners:
                self._listeners.remove(callback)

        return _remove

    def add_sent_listener(
        self, callback: Callable[[str, str, str], None]
    ) -> Callable[[], None]:
        """Register a listener called with (remote_id, button_id, label) after each send."""
        self._sent_listeners.append(callback)

        def _remove() -> None:
            if callback in self._sent_listeners:
                self._sent_listeners.remove(callback)

        return _remove

    def list_remotes(self) -> list[dict[str, Any]]:
        """Return all saved remotes sorted by display order."""
        items = sorted(
            self._remotes.values(),
            key=lambda r: (r.get("order", 0), r.get("created_at", "")),
        )
        return [deepcopy(item) for item in items]

    def get_remote(self, remote_id: str) -> dict[str, Any] | None:
        """Return a single remote by id."""
        item = self._remotes.get(remote_id)
        return deepcopy(item) if item else None

    async def async_save_remote(self, data: dict[str, Any]) -> dict[str, Any]:
        """Create or update a virtual remote."""
        remote_id = _clean_str(data.get("id"), max_len=64)
        existing = self._remotes.get(remote_id) if remote_id else None
        remote = normalize_remote(
            data, existing=existing, default_order=len(self._remotes)
        )
        self._remotes[remote["id"]] = remote
        await self._async_persist()
        return deepcopy(remote)

    async def async_delete_remote(self, remote_id: str) -> bool:
        """Delete a virtual remote."""
        if remote_id not in self._remotes:
            return False
        del self._remotes[remote_id]
        await self._async_persist()
        return True

    async def async_duplicate_remote(
        self, remote_id: str, new_name: str | None = None
    ) -> dict[str, Any]:
        """Clone an existing remote (including learned codes)."""
        source = self._remotes.get(remote_id)
        if source is None:
            raise KeyError(f"Remote {remote_id} not found")
        clone = deepcopy(source)
        clone.pop("id", None)
        clone.pop("last_sent", None)
        clone.pop("plug_entity_id", None)  # one plug belongs to one device
        clone["name"] = _clean_str(new_name, max_len=64) or f"{source['name']} Copy"
        clone["order"] = len(self._remotes)
        return await self.async_save_remote(clone)

    async def async_reorder(self, remote_ids: list[str]) -> list[dict[str, Any]]:
        """Update display order of remotes."""
        order_idx = 0
        for rid in remote_ids:
            if rid in self._remotes:
                self._remotes[rid]["order"] = order_idx
                order_idx += 1
        for rid, rem in self._remotes.items():
            if rid not in remote_ids:
                rem["order"] = order_idx
                order_idx += 1
        await self._async_persist()
        return self.list_remotes()

    async def async_record_sent(
        self, remote_id: str, button_id: str, label: str
    ) -> None:
        """Record the last transmitted button timestamp without blocking sends on disk I/O."""
        remote = self._remotes.get(remote_id)
        if remote is None:
            return
        remote["last_sent"] = {
            "button_id": button_id,
            "label": label,
            "at": _utc_now(),
        }
        for listener in list(self._sent_listeners):
            listener(remote_id, button_id, label)
        if hasattr(self._store, "async_delay_save"):
            self._store.async_delay_save(self._serialize_store, 5.0)
        else:
            await self._store.async_save(self._serialize_store())
