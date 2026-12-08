"""Bridge-agnostic IR discovery, learning, and transmitting."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
import logging
import re
import time
from typing import Any

from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
)
from homeassistant.helpers.event import (
    async_track_state_change_event,
    async_track_state_report_event,
)

from .const import (
    DEFAULT_LEARN_TIMEOUT,
    DEFAULT_MODULATION_HZ,
    DEFAULT_REPEAT_DELAY_MS,
    DOMAIN,
)

_LOGGER = logging.getLogger(__name__)

# RemoteEntityFeature.LEARN_COMMAND == 1
REMOTE_FEATURE_LEARN = 1

_LEARN_ENTITY_RE = re.compile(r"(learn_ir_code|learn_ir|ir_learn)$")
_LEARNED_CODE_RE = re.compile(r"(learned_ir_code|last_ir_code)$")
_SEND_TEXT_RE = re.compile(r"(ir_code_to_send|send_ir_code)$")

_PRONTO_RE = re.compile(r"^(?:[0-9a-fA-F]{4}\s+){5,}[0-9a-fA-F]{4}$")


def parse_pronto_hex(pronto: str) -> tuple[list[int], int]:
    """Decode raw Pronto CCF hex (0000 ...) into (timings_us, modulation_hz)."""
    cleaned = " ".join(pronto.strip().split())
    if not _PRONTO_RE.match(cleaned):
        raise ValueError("Pronto hex must be space-separated 4-digit hex words.")
    words = [int(w, 16) for w in cleaned.split()]
    if words[0] != 0x0000:
        raise ValueError("Only raw learned Pronto codes starting with 0000 are supported.")
    freq_code = words[1]
    if freq_code <= 0:
        raise ValueError("Invalid Pronto carrier frequency word.")
    period_us = freq_code * 0.241246
    modulation = int(round(1_000_000.0 / period_us))
    seq1_pairs = words[2]
    seq2_pairs = words[3]
    pair_words = words[4:]
    expected_words = (seq1_pairs + seq2_pairs) * 2
    if len(pair_words) < expected_words or expected_words == 0:
        raise ValueError("Pronto hex payload is truncated.")

    timings: list[int] = []
    for idx in range(0, expected_words, 2):
        mark = max(1, int(round(pair_words[idx] * period_us)))
        space = max(1, int(round(pair_words[idx + 1] * period_us)))
        timings.append(mark)
        timings.append(-space)
    return timings, modulation


def _build_infrared_command(
    timings: list[int], modulation: int = DEFAULT_MODULATION_HZ, repeat_count: int = 0
) -> Any:
    """Build an infrared_protocols Command carrying raw pulse/space timings."""
    from infrared_protocols.commands import Command as InfraredCommand

    class _RawTimingsCommand(InfraredCommand):
        def __init__(self, raw: list[int], mod: int, repeats: int) -> None:
            super().__init__(modulation=mod, repeat_count=repeats)
            self._timings = list(raw)

        def get_raw_timings(self) -> list[int]:
            return list(self._timings)

    return _RawTimingsCommand(timings, modulation, repeat_count)


@dataclass(slots=True)
class DiscoveredBridge:
    """Normalized representation of any IR blaster / bridge in Home Assistant."""

    bridge_id: str
    device_id: str | None
    name: str
    area: str | None
    manufacturer: str | None
    model: str | None
    adapter: str  # z2m_hybrid | z2m_tuya | ha_infrared | ha_remote
    online: bool
    learn_entity: str | None = None
    learned_code_entity: str | None = None
    send_text_entity: str | None = None
    infrared_emitter_entity: str | None = None
    infrared_receiver_entity: str | None = None
    remote_entity: str | None = None
    temperature_entity: str | None = None
    humidity_entity: str | None = None
    battery_entity: str | None = None
    capabilities: dict[str, bool] = field(default_factory=dict)

    def to_dict(self, hass: HomeAssistant) -> dict[str, Any]:
        """Serialize bridge with live telemetry for the frontend."""
        telemetry: dict[str, Any] = {}
        if self.temperature_entity:
            st = hass.states.get(self.temperature_entity)
            if st and st.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN, ""):
                telemetry["temperature"] = st.state
                telemetry["temperature_unit"] = st.attributes.get(
                    "unit_of_measurement", ""
                )
        if self.humidity_entity:
            st = hass.states.get(self.humidity_entity)
            if st and st.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN, ""):
                telemetry["humidity"] = st.state
        if self.battery_entity:
            st = hass.states.get(self.battery_entity)
            if st and st.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN, ""):
                telemetry["battery"] = st.state

        return {
            "bridge_id": self.bridge_id,
            "device_id": self.device_id,
            "name": self.name,
            "area": self.area,
            "manufacturer": self.manufacturer,
            "model": self.model,
            "adapter": self.adapter,
            "online": self.online,
            "entities": {
                "learn": self.learn_entity,
                "learned_code": self.learned_code_entity,
                "send_text": self.send_text_entity,
                "infrared_emitter": self.infrared_emitter_entity,
                "infrared_receiver": self.infrared_receiver_entity,
                "remote": self.remote_entity,
            },
            "telemetry": telemetry,
            "capabilities": dict(self.capabilities),
        }


def _format_device_name(device: dr.DeviceEntry, area_name: str | None) -> str:
    raw = (device.name_by_user or device.name or "IR Bridge").strip()
    if area_name and not raw.lower().startswith(area_name.lower()):
        return f"{area_name} {raw}"
    return raw


def _is_entity_online(hass: HomeAssistant, entity_id: str | None) -> bool:
    if not entity_id:
        return False
    state = hass.states.get(entity_id)
    if state is None:
        return False
    return state.state != STATE_UNAVAILABLE


def discover_bridges(hass: HomeAssistant) -> list[DiscoveredBridge]:
    """Auto-discover all IR bridges across Zigbee2MQTT, native infrared, and remote."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    area_reg = ar.async_get(hass)

    area_names = {area.id: area.name for area in area_reg.async_list_areas()}

    by_device: dict[str, list[er.RegistryEntry]] = {}
    standalone: list[er.RegistryEntry] = []

    for entry in ent_reg.entities.values():
        if entry.disabled_by is not None:
            continue
        if getattr(entry, "platform", None) == DOMAIN:
            continue
        if entry.device_id:
            by_device.setdefault(entry.device_id, []).append(entry)
        elif entry.domain in ("infrared", "remote"):
            standalone.append(entry)

    bridges: list[DiscoveredBridge] = []

    for device_id, entries in by_device.items():
        device = dev_reg.async_get(device_id)
        if device is None or device.disabled_by is not None:
            continue

        learn_entity: str | None = None
        learned_code_entity: str | None = None
        send_text_entity: str | None = None
        infrared_emitter: str | None = None
        infrared_receiver: str | None = None
        remote_entity: str | None = None
        temp_entity: str | None = None
        hum_entity: str | None = None
        batt_entity: str | None = None

        for ent in entries:
            eid = ent.entity_id
            dom = ent.domain
            obj_id = eid.split(".", 1)[1] if "." in eid else eid
            st = hass.states.get(eid)
            dev_cls = (st.attributes.get("device_class") if st else None) or ent.device_class or ent.original_device_class

            if dom in ("button", "switch") and _LEARN_ENTITY_RE.search(obj_id):
                learn_entity = eid
            elif dom == "sensor" and _LEARNED_CODE_RE.search(obj_id):
                learned_code_entity = eid
            elif dom == "text" and _SEND_TEXT_RE.search(obj_id):
                send_text_entity = eid
            elif dom == "infrared":
                if dev_cls == "emitter" or "emitter" in obj_id:
                    infrared_emitter = eid
                elif dev_cls == "receiver" or "timings" in obj_id or "receiver" in obj_id:
                    infrared_receiver = eid
            elif dom == "remote":
                features = int((st.attributes.get("supported_features", 0) if st else 0) or 0)
                if features & REMOTE_FEATURE_LEARN:
                    remote_entity = eid
            elif dom == "sensor":
                if dev_cls == "temperature" and not temp_entity:
                    temp_entity = eid
                elif dev_cls == "humidity" and not hum_entity:
                    hum_entity = eid
                elif dev_cls == "battery" and not batt_entity:
                    batt_entity = eid

        has_tuya = bool(send_text_entity or (learn_entity and learned_code_entity))
        has_native_ir = bool(infrared_emitter or infrared_receiver)
        has_remote = bool(remote_entity)

        if not (has_tuya or has_native_ir or has_remote):
            continue

        if has_tuya and has_native_ir:
            adapter = "z2m_hybrid"
        elif has_tuya:
            adapter = "z2m_tuya"
        elif has_native_ir:
            adapter = "ha_infrared"
        else:
            adapter = "ha_remote"

        area_name = area_names.get(device.area_id) if device.area_id else None
        primary_checks = [
            send_text_entity,
            infrared_emitter,
            learn_entity,
            remote_entity,
            infrared_receiver,
        ]
        online = any(_is_entity_online(hass, eid) for eid in primary_checks if eid)

        bridges.append(
            DiscoveredBridge(
                bridge_id=device_id,
                device_id=device_id,
                name=_format_device_name(device, area_name),
                area=area_name,
                manufacturer=device.manufacturer,
                model=device.model_id or device.model,
                adapter=adapter,
                online=online,
                learn_entity=learn_entity,
                learned_code_entity=learned_code_entity,
                send_text_entity=send_text_entity,
                infrared_emitter_entity=infrared_emitter,
                infrared_receiver_entity=infrared_receiver,
                remote_entity=remote_entity,
                temperature_entity=temp_entity,
                humidity_entity=hum_entity,
                battery_entity=batt_entity,
                capabilities={
                    "can_learn": bool(
                        learn_entity or infrared_receiver or remote_entity
                    ),
                    "can_send": bool(
                        send_text_entity or infrared_emitter or remote_entity
                    ),
                    "supports_tuya_code": bool(send_text_entity),
                    "supports_raw_timings": bool(infrared_emitter),
                    "supports_pronto": bool(infrared_emitter),
                    "supports_remote_command": bool(remote_entity),
                },
            )
        )

    # Standalone infrared / learnable remote entities without a device record
    for ent in standalone:
        eid = ent.entity_id
        st = hass.states.get(eid)
        if st is None:
            continue
        area_name = area_names.get(ent.area_id) if ent.area_id else None
        if ent.domain == "infrared":
            dev_cls = st.attributes.get("device_class") or ent.device_class
            is_emitter = dev_cls == "emitter"
            is_receiver = dev_cls == "receiver"
            if not (is_emitter or is_receiver):
                continue
            bridges.append(
                DiscoveredBridge(
                    bridge_id=f"entity:{eid}",
                    device_id=None,
                    name=st.attributes.get("friendly_name") or eid,
                    area=area_name,
                    manufacturer=None,
                    model="Native Infrared",
                    adapter="ha_infrared",
                    online=st.state != STATE_UNAVAILABLE,
                    infrared_emitter_entity=eid if is_emitter else None,
                    infrared_receiver_entity=eid if is_receiver else None,
                    capabilities={
                        "can_learn": is_receiver,
                        "can_send": is_emitter,
                        "supports_tuya_code": False,
                        "supports_raw_timings": is_emitter,
                        "supports_pronto": is_emitter,
                        "supports_remote_command": False,
                    },
                )
            )
        elif ent.domain == "remote":
            features = int(st.attributes.get("supported_features", 0) or 0)
            if not (features & REMOTE_FEATURE_LEARN):
                continue
            bridges.append(
                DiscoveredBridge(
                    bridge_id=f"entity:{eid}",
                    device_id=None,
                    name=st.attributes.get("friendly_name") or eid,
                    area=area_name,
                    manufacturer=None,
                    model="IR Remote Bridge",
                    adapter="ha_remote",
                    online=st.state != STATE_UNAVAILABLE,
                    remote_entity=eid,
                    capabilities={
                        "can_learn": True,
                        "can_send": True,
                        "supports_tuya_code": False,
                        "supports_raw_timings": False,
                        "supports_pronto": False,
                        "supports_remote_command": True,
                    },
                )
            )

    bridges.sort(key=lambda b: (not b.online, b.name.lower()))
    return bridges


class IrBridgeManager:
    """Coordinates bridge-agnostic IR learning and transmitting."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        self._send_locks: dict[str, asyncio.Lock] = {}
        self._bridge_ready_at: dict[str, float] = {}
        self._active_learns: dict[str, asyncio.Task[dict[str, Any]]] = {}

    def _lock_for(self, bridge_id: str) -> asyncio.Lock:
        lock = self._send_locks.get(bridge_id)
        if lock is None:
            lock = asyncio.Lock()
            self._send_locks[bridge_id] = lock
        return lock

    def get_bridge(self, bridge_id: str | None = None) -> DiscoveredBridge:
        """Resolve a bridge by id, or pick the first online bridge if omitted."""
        bridges = discover_bridges(self._hass)
        if not bridges:
            raise HomeAssistantError(
                "No IR bridges were found in Home Assistant."
            )
        if not bridge_id:
            return bridges[0]
        for bridge in bridges:
            if bridge.bridge_id == bridge_id:
                return bridge
        raise HomeAssistantError(
            f"IR bridge '{bridge_id}' is no longer available in Home Assistant."
        )

    def cancel_learn(self, bridge_id: str | None = None) -> bool:
        """Cancel an in-flight learn task on a bridge (or all bridges)."""
        cancelled = False
        targets = (
            [bridge_id]
            if bridge_id and bridge_id in self._active_learns
            else list(self._active_learns.keys())
        )
        for bid in targets:
            task = self._active_learns.pop(bid, None)
            if task and not task.done():
                task.cancel()
                cancelled = True
        return cancelled

    async def async_learn(
        self,
        bridge_id: str | None = None,
        timeout: int = DEFAULT_LEARN_TIMEOUT,
        remote_device: str | None = None,
        remote_command: str | None = None,
    ) -> dict[str, Any]:
        """Put a bridge into learn mode and wait for an IR button press."""
        bridge = self.get_bridge(bridge_id)
        if not bridge.online:
            raise HomeAssistantError(
                f"{bridge.name} appears to be offline."
            )
        if not bridge.capabilities.get("can_learn"):
            raise HomeAssistantError(
                f"{bridge.name} does not support IR learning."
            )

        # Cancel any stale learn session on this bridge first.
        self.cancel_learn(bridge.bridge_id)

        timeout_s = max(5, min(60, int(timeout)))
        task = self._hass.async_create_task(
            self._run_learn(bridge, timeout_s, remote_device, remote_command)
        )
        self._active_learns[bridge.bridge_id] = task
        try:
            return await task
        finally:
            if self._active_learns.get(bridge.bridge_id) is task:
                self._active_learns.pop(bridge.bridge_id, None)

    async def _run_learn(
        self,
        bridge: DiscoveredBridge,
        timeout_s: int,
        remote_device: str | None,
        remote_command: str | None,
    ) -> dict[str, Any]:
        if bridge.adapter == "ha_remote" and bridge.remote_entity:
            return await self._learn_via_remote(
                bridge, timeout_s, remote_device, remote_command
            )

        captured: dict[str, Any] = {}
        first_hit = asyncio.Event()
        both_expected = bool(
            bridge.learned_code_entity and bridge.infrared_receiver_entity
        )
        all_done = asyncio.Event()
        unsubs: list[CALLBACK_TYPE] = []

        @callback
        def _record_code(value: str | None) -> None:
            text = (value or "").strip()
            if not text or text in (STATE_UNAVAILABLE, STATE_UNKNOWN):
                return
            captured["code"] = text
            first_hit.set()
            if not both_expected or "timings" in captured:
                all_done.set()

        @callback
        def _on_code_state(event: Event[Any]) -> None:
            new_state = event.data.get("new_state")
            if new_state is not None:
                _record_code(new_state.state)

        @callback
        def _on_ir_signal(signal: Any) -> None:
            raw_timings = getattr(signal, "timings", None)
            if raw_timings:
                captured["timings"] = [int(x) for x in raw_timings]
                mod = getattr(signal, "modulation", None)
                if mod:
                    captured["modulation"] = int(mod)
                first_hit.set()
                if not both_expected or "code" in captured:
                    all_done.set()

        try:
            if bridge.learned_code_entity:
                unsubs.append(
                    async_track_state_change_event(
                        self._hass, [bridge.learned_code_entity], _on_code_state
                    )
                )
                unsubs.append(
                    async_track_state_report_event(
                        self._hass, [bridge.learned_code_entity], _on_code_state
                    )
                )

            if bridge.infrared_receiver_entity:
                try:
                    from homeassistant.components import infrared

                    unsubs.append(
                        infrared.async_subscribe_receiver(
                            self._hass,
                            bridge.infrared_receiver_entity,
                            _on_ir_signal,
                        )
                    )
                except Exception as err:  # noqa: BLE001
                    _LOGGER.debug(
                        "Could not subscribe to infrared receiver %s: %s",
                        bridge.infrared_receiver_entity,
                        err,
                    )

            # Trigger learn mode on Z2M / Tuya bridges.
            if bridge.learn_entity:
                dom = bridge.learn_entity.split(".", 1)[0]
                if dom == "button":
                    await self._hass.services.async_call(
                        "button",
                        "press",
                        {"entity_id": bridge.learn_entity},
                        blocking=True,
                    )
                elif dom == "switch":
                    await self._hass.services.async_call(
                        "switch",
                        "turn_on",
                        {"entity_id": bridge.learn_entity},
                        blocking=True,
                    )

            try:
                await asyncio.wait_for(first_hit.wait(), timeout=timeout_s)
            except TimeoutError as err:
                raise HomeAssistantError(
                    f"No IR signal received by {bridge.name} within {timeout_s} seconds."
                ) from err

            # Give sibling signal (e.g. learned_ir_timings alongside learned_ir_code)
            # a brief grace window so we store both for cross-bridge portability.
            if both_expected and not all_done.is_set():
                try:
                    await asyncio.wait_for(all_done.wait(), timeout=0.6)
                except TimeoutError:
                    pass

            if "code" in captured and "timings" in captured:
                fmt = "tuya_hybrid"
            elif "code" in captured:
                fmt = "tuya_b64"
            else:
                fmt = "raw_timings"

            result: dict[str, Any] = {
                "format": fmt,
                "modulation": captured.get("modulation", DEFAULT_MODULATION_HZ),
                "bridge_id": bridge.bridge_id,
                "captured_at": datetime.now(timezone.utc).isoformat(),
            }
            if "code" in captured:
                result["code"] = captured["code"]
            if "timings" in captured:
                result["timings"] = captured["timings"]
            return result
        finally:
            for unsub in unsubs:
                try:
                    unsub()
                except Exception:  # noqa: BLE001
                    pass
            # Turn off switch-based learn mode cleanly if applicable.
            if bridge.learn_entity and bridge.learn_entity.startswith("switch."):
                try:
                    await self._hass.services.async_call(
                        "switch",
                        "turn_off",
                        {"entity_id": bridge.learn_entity},
                        blocking=False,
                    )
                except Exception:  # noqa: BLE001
                    pass

    async def _learn_via_remote(
        self,
        bridge: DiscoveredBridge,
        timeout_s: int,
        remote_device: str | None,
        remote_command: str | None,
    ) -> dict[str, Any]:
        """Learn an IR command on a Broadlink/Harmony/ESPHome remote.* entity."""
        dev_name = (remote_device or "rf_dashboard").strip()
        cmd_name = (remote_command or "button").strip()
        service_data: dict[str, Any] = {
            "entity_id": bridge.remote_entity,
            "device": dev_name,
            "command": cmd_name,
            "command_type": "ir",
            "timeout": timeout_s,
        }
        await self._hass.services.async_call(
            "remote", "learn_command", service_data, blocking=True
        )
        return {
            "format": "remote_command",
            "remote_device": dev_name,
            "remote_command": cmd_name,
            "modulation": DEFAULT_MODULATION_HZ,
            "bridge_id": bridge.bridge_id,
            "captured_at": datetime.now(timezone.utc).isoformat(),
        }

    async def async_send(
        self,
        bridge_id: str | None,
        signal: dict[str, Any],
        repeats: int = 1,
        delay_ms: int = DEFAULT_REPEAT_DELAY_MS,
    ) -> dict[str, Any]:
        """Transmit an IR signal through any compatible bridge."""
        bridge = self.get_bridge(bridge_id)
        if not bridge.online:
            raise HomeAssistantError(
                f"{bridge.name} is offline. Nothing was transmitted."
            )
        if not bridge.capabilities.get("can_send"):
            raise HomeAssistantError(
                f"{bridge.name} cannot transmit IR signals."
            )

        code = (signal.get("code") or "").strip() if isinstance(signal, dict) else ""
        timings = signal.get("timings") if isinstance(signal, dict) else None
        pronto = (signal.get("pronto") or "").strip() if isinstance(signal, dict) else ""
        remote_device = (
            (signal.get("remote_device") or "").strip()
            if isinstance(signal, dict)
            else ""
        )
        remote_command = (
            (signal.get("remote_command") or "").strip()
            if isinstance(signal, dict)
            else ""
        )
        modulation = int(signal.get("modulation") or DEFAULT_MODULATION_HZ)

        if pronto and not timings:
            timings, modulation = parse_pronto_hex(pronto)

        repeat_count = max(1, min(10, int(repeats)))

        async with self._lock_for(bridge.bridge_id):
            # Pace back-to-back commands on the same bridge so the previous IR
            # waveform finishes on-air before the next one starts (0 ms wait on
            # single taps; prevents Zigbee collisions & accidental hold-ramps).
            now_mono = time.monotonic()
            ready_at = self._bridge_ready_at.get(bridge.bridge_id, 0.0)
            if ready_at > now_mono:
                await asyncio.sleep(ready_at - now_mono)

            # Path 1: Z2M / Tuya native base64 IR code via text.*_ir_code_to_send
            if code and bridge.send_text_entity:
                for i in range(repeat_count):
                    await self._hass.services.async_call(
                        "text",
                        "set_value",
                        {"entity_id": bridge.send_text_entity, "value": code},
                        blocking=True,
                    )
                    if i + 1 < repeat_count:
                        await asyncio.sleep(max(0.05, delay_ms / 1000.0))
                self._bridge_ready_at[bridge.bridge_id] = time.monotonic() + 0.18
                return {"transport": "z2m_text", "bridge_id": bridge.bridge_id}

            # Path 2: HA 2026.x native infrared.* emitter (universal across bridges!)
            if timings and bridge.infrared_emitter_entity:
                from homeassistant.components import infrared

                int_timings = [int(x) for x in timings]
                cmd = _build_infrared_command(
                    timings=int_timings,
                    modulation=modulation,
                    repeat_count=max(0, repeat_count - 1),
                )
                await infrared.async_send_command(
                    self._hass, bridge.infrared_emitter_entity, cmd
                )
                air_secs = sum(abs(x) for x in int_timings) / 1_000_000.0
                cooldown = max(0.14, min(0.32, air_secs + 0.06))
                self._bridge_ready_at[bridge.bridge_id] = time.monotonic() + cooldown
                return {"transport": "ha_infrared", "bridge_id": bridge.bridge_id}

            # Path 3: HA remote.* entity (Broadlink / Xiaomi / Harmony)
            if bridge.remote_entity and (remote_command or code):
                cmd_payload = remote_command or (
                    code if code.startswith("b64:") else f"b64:{code}"
                )
                svc_data: dict[str, Any] = {
                    "entity_id": bridge.remote_entity,
                    "command": cmd_payload,
                    "num_repeats": repeat_count,
                    "delay_secs": round(max(0.05, delay_ms / 1000.0), 2),
                }
                if remote_device:
                    svc_data["device"] = remote_device
                await self._hass.services.async_call(
                    "remote", "send_command", svc_data, blocking=True
                )
                self._bridge_ready_at[bridge.bridge_id] = time.monotonic() + 0.15
                return {"transport": "ha_remote", "bridge_id": bridge.bridge_id}

            raise HomeAssistantError(
                f"{bridge.name} cannot transmit this signal format. "
                "Re-learn the button with this bridge or store raw timings."
            )
