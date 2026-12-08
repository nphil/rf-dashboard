"""Unit tests for RF Dashboard IR store, bridge discovery, Pronto decoding, and learning/sending."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from custom_components.rf_dashboard.const import BUILT_IN_PRESETS, DEVICE_TYPES, DOMAIN
from custom_components.rf_dashboard.ir_bridges import (
    IrBridgeManager,
    discover_bridges,
    parse_pronto_hex,
)
from custom_components.rf_dashboard.ir_library import (
    IrCodeLibrary,
    decode_broadlink_b64_to_timings,
    encode_flipper_parsed,
    parse_flipper_ir_text,
    parse_smartir_json,
    trim_raw_timings,
)
from custom_components.rf_dashboard.ir_store import IrRemoteStore, normalize_remote
from custom_components.rf_dashboard.remote import VirtualIrRemote
from custom_components.rf_dashboard.websocket_api import _resolve_room_climate


class _FakeState:
    def __init__(self, entity_id: str, state: str, attributes: dict | None = None) -> None:
        self.entity_id = entity_id
        self.state = state
        self.attributes = attributes or {}


class _FakeStates:
    def __init__(self, initial: dict[str, _FakeState]) -> None:
        self._states = dict(initial)

    def get(self, entity_id: str) -> _FakeState | None:
        return self._states.get(entity_id)


def _make_mock_hass(devices, entities, areas, states):
    hass = MagicMock()
    hass.states = _FakeStates(states)
    hass.bus = MagicMock()
    hass.services = MagicMock()
    hass.services.async_call = AsyncMock()
    hass.async_create_task = lambda coro: asyncio.create_task(coro)

    dev_map = {d.id: d for d in devices}
    dev_reg = MagicMock()
    dev_reg.async_get = lambda did: dev_map.get(did)

    ent_reg = MagicMock()
    ent_reg.entities = {e.entity_id: e for e in entities}

    area_reg = MagicMock()
    area_reg.async_list_areas = lambda: areas

    return hass, dev_reg, ent_reg, area_reg


def test_built_in_heater_preset_matches_handset_layout():
    heater = next(p for p in BUILT_IN_PRESETS if p["id"] == "oil_heater")
    assert heater["columns"] == 2
    assert heater["chassis"] == "handset"
    ids = [b["id"] for b in heater["buttons"]]
    assert ids == ["power", "level_up", "mode", "level_down", "timer", "display", "mute"]
    assert heater["buttons"][0]["span"] == 2


def test_parse_pronto_hex_valid_and_invalid():
    # Standard 38kHz Pronto (006D ~= 38028 Hz) with 2 mark/space pairs
    pronto = "0000 006D 0002 0000 0015 0015 0015 0040"
    timings, mod = parse_pronto_hex(pronto)
    assert 37500 <= mod <= 38500
    assert len(timings) == 4
    assert timings[0] > 0 and timings[1] < 0 and timings[2] > 0 and timings[3] < 0
    assert abs(timings[3]) > abs(timings[1])

    with pytest.raises(ValueError):
        parse_pronto_hex("not pronto")

    with pytest.raises(ValueError):
        parse_pronto_hex("0100 006D 0001 0000 0015 0015")


def test_normalize_remote_validates_and_normalizes_timings():
    raw = {
        "name": "Dreo Oil Heater",
        "area": "Living Room",
        "columns": 2,
        "accent": "#E87B35",
        "buttons": [
            {
                "id": "power",
                "label": "Power",
                "icon": "mdi:power",
                "span": 2,
                "signal": {"timings": [9000, 4500, 560, 560]},
            },
            {
                "id": "power",  # duplicate id must be deduplicated
                "label": "Mode",
                "icon": "bad-icon",
                "span": 99,
            },
        ],
    }
    norm = normalize_remote(raw)
    assert norm["name"] == "Dreo Oil Heater"
    assert norm["buttons"][0]["signal"]["timings"] == [9000, -4500, 560, -560]
    assert norm["buttons"][1]["id"] != "power"
    assert norm["buttons"][1]["icon"] == "mdi:gesture-tap-button"
    assert norm["buttons"][1]["span"] == 3

    with pytest.raises(ValueError):
        normalize_remote({"name": "   "})


def test_device_types_and_custom_image_validation():
    assert len(DEVICE_TYPES) >= 15
    assert all(d["icon"].startswith("mdi:") for d in DEVICE_TYPES)

    # Valid data URL is kept and visual_mode="image" persists
    valid_img = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA="
    rem = normalize_remote(
        {
            "name": "Office Heater",
            "device_type": "oil_heater",
            "visual_mode": "image",
            "custom_image": valid_img,
            "image_fit": "cover",
            "buttons": [],
        }
    )
    assert rem["device_type"] == "oil_heater"
    assert rem["visual_mode"] == "image"
    assert rem["custom_image"] == valid_img
    assert rem["image_fit"] == "cover"

    # Untrusted URL scheme is stripped and visual_mode falls back to svg
    bad = normalize_remote(
        {
            "name": "Bad Image",
            "device_type": "tv",
            "visual_mode": "image",
            "custom_image": "https://evil.example/x.png",
            "buttons": [],
        }
    )
    assert bad["custom_image"] == ""
    assert bad["visual_mode"] == "svg"


@pytest.mark.asyncio
async def test_ir_store_crud_and_persistence():
    hass = MagicMock()
    hass.bus = MagicMock()
    saved_blob = {}

    with patch("custom_components.rf_dashboard.ir_store.Store") as store_cls:
        fake_store = MagicMock()
        fake_store.async_load = AsyncMock(side_effect=lambda: saved_blob.get("data"))
        fake_store.async_save = AsyncMock(
            side_effect=lambda d: saved_blob.__setitem__("data", d)
        )
        store_cls.return_value = fake_store

        store = IrRemoteStore(hass)
        await store.async_load()
        assert store.list_remotes() == []

        created = await store.async_save_remote(
            {
                "name": "Dreo Oil Heater",
                "area": "Living Room",
                "bridge_id": "bridge_1",
                "buttons": [
                    {
                        "id": "power",
                        "label": "Power",
                        "icon": "mdi:power",
                        "span": 2,
                        "signal": {"code": "BUoC...", "timings": [9000, -4500]},
                    }
                ],
            }
        )
        assert created["id"].startswith("rem_")
        assert len(store.list_remotes()) == 1

        cloned = await store.async_duplicate_remote(created["id"], "Bedroom Dreo")
        assert cloned["name"] == "Bedroom Dreo"
        assert cloned["id"] != created["id"]
        assert len(store.list_remotes()) == 2

        reordered = await store.async_reorder([cloned["id"], created["id"]])
        assert [r["id"] for r in reordered] == [cloned["id"], created["id"]]

        assert await store.async_delete_remote(cloned["id"]) is True
        assert await store.async_delete_remote("missing") is False
        assert len(store.list_remotes()) == 1


def test_discover_bridges_hybrid_z2m_and_excludes_non_learnable_tv_remotes():
    devices = [
        SimpleNamespace(
            id="dev_ir_1",
            name="Living Room IR Remote",
            name_by_user="IR Remote",
            area_id="living_room",
            manufacturer="HOBEIAN",
            model="Smart IR remote switch",
            model_id="ZG-IR01",
            disabled_by=None,
        ),
        SimpleNamespace(
            id="dev_appletv",
            name="Apple TV",
            name_by_user=None,
            area_id="living_room",
            manufacturer="Apple",
            model="Apple TV 4K",
            model_id=None,
            disabled_by=None,
        ),
        SimpleNamespace(
            id="dev_broadlink",
            name="Office RM4",
            name_by_user="RM4 Mini",
            area_id="office",
            manufacturer="Broadlink",
            model="RM4 mini",
            model_id=None,
            disabled_by=None,
        ),
    ]
    areas = [
        SimpleNamespace(id="living_room", name="Living Room"),
        SimpleNamespace(id="office", name="Office"),
    ]
    entities = [
        SimpleNamespace(entity_id="button.living_room_ir_remote_learn_ir_code", domain="button", device_id="dev_ir_1", disabled_by=None, device_class=None, original_device_class=None, area_id=None),
        SimpleNamespace(entity_id="sensor.living_room_ir_remote_learned_ir_code", domain="sensor", device_id="dev_ir_1", disabled_by=None, device_class=None, original_device_class=None, area_id=None),
        SimpleNamespace(entity_id="text.living_room_ir_remote_ir_code_to_send", domain="text", device_id="dev_ir_1", disabled_by=None, device_class=None, original_device_class=None, area_id=None),
        SimpleNamespace(entity_id="infrared.living_room_ir_remote_ir_emitter", domain="infrared", device_id="dev_ir_1", disabled_by=None, device_class="emitter", original_device_class="emitter", area_id=None),
        SimpleNamespace(entity_id="infrared.living_room_ir_remote_learned_ir_timings", domain="infrared", device_id="dev_ir_1", disabled_by=None, device_class="receiver", original_device_class="receiver", area_id=None),
        SimpleNamespace(entity_id="sensor.living_room_ir_remote_temperature", domain="sensor", device_id="dev_ir_1", disabled_by=None, device_class="temperature", original_device_class="temperature", area_id=None),
        SimpleNamespace(entity_id="sensor.living_room_ir_remote_humidity", domain="sensor", device_id="dev_ir_1", disabled_by=None, device_class="humidity", original_device_class="humidity", area_id=None),
        SimpleNamespace(entity_id="sensor.living_room_ir_remote_battery", domain="sensor", device_id="dev_ir_1", disabled_by=None, device_class="battery", original_device_class="battery", area_id=None),
        SimpleNamespace(entity_id="remote.living_room_apple_tv", domain="remote", device_id="dev_appletv", disabled_by=None, device_class=None, original_device_class=None, area_id=None),
        SimpleNamespace(entity_id="remote.office_rm4", domain="remote", device_id="dev_broadlink", disabled_by=None, device_class=None, original_device_class=None, area_id=None),
    ]
    states = {
        "button.living_room_ir_remote_learn_ir_code": _FakeState("button.living_room_ir_remote_learn_ir_code", "unknown"),
        "text.living_room_ir_remote_ir_code_to_send": _FakeState("text.living_room_ir_remote_ir_code_to_send", "unknown"),
        "infrared.living_room_ir_remote_ir_emitter": _FakeState("infrared.living_room_ir_remote_ir_emitter", "unknown", {"device_class": "emitter"}),
        "infrared.living_room_ir_remote_learned_ir_timings": _FakeState("infrared.living_room_ir_remote_learned_ir_timings", "unknown", {"device_class": "receiver"}),
        "sensor.living_room_ir_remote_temperature": _FakeState("sensor.living_room_ir_remote_temperature", "71.4", {"device_class": "temperature", "unit_of_measurement": "°F"}),
        "sensor.living_room_ir_remote_humidity": _FakeState("sensor.living_room_ir_remote_humidity", "62", {"device_class": "humidity"}),
        "sensor.living_room_ir_remote_battery": _FakeState("sensor.living_room_ir_remote_battery", "100", {"device_class": "battery"}),
        "remote.living_room_apple_tv": _FakeState("remote.living_room_apple_tv", "off", {"supported_features": 0}),
        "remote.office_rm4": _FakeState("remote.office_rm4", "on", {"supported_features": 1}),
    }

    hass, dev_reg, ent_reg, area_reg = _make_mock_hass(devices, entities, areas, states)
    with (
        patch("custom_components.rf_dashboard.ir_bridges.dr.async_get", return_value=dev_reg),
        patch("custom_components.rf_dashboard.ir_bridges.er.async_get", return_value=ent_reg),
        patch("custom_components.rf_dashboard.ir_bridges.ar.async_get", return_value=area_reg),
    ):
        bridges = discover_bridges(hass)

    assert len(bridges) == 2
    by_id = {b.bridge_id: b for b in bridges}
    assert "dev_appletv" not in by_id

    z2m = by_id["dev_ir_1"]
    assert z2m.name == "Living Room IR Remote"
    assert z2m.adapter == "z2m_hybrid"
    assert z2m.online is True
    assert z2m.capabilities["can_learn"] is True
    assert z2m.capabilities["can_send"] is True
    assert z2m.capabilities["supports_raw_timings"] is True
    payload = z2m.to_dict(hass)
    assert payload["telemetry"]["temperature"] == "71.4"
    assert payload["telemetry"]["humidity"] == "62"
    assert payload["telemetry"]["battery"] == "100"

    rm4 = by_id["dev_broadlink"]
    assert rm4.name == "Office RM4 Mini"
    assert rm4.adapter == "ha_remote"


@pytest.mark.asyncio
async def test_send_uses_z2m_text_when_tuya_code_present():
    devices = [
        SimpleNamespace(
            id="dev_ir_1",
            name="Living Room IR Remote",
            name_by_user="IR Remote",
            area_id="living_room",
            manufacturer="HOBEIAN",
            model="ZG-IR01",
            model_id="ZG-IR01",
            disabled_by=None,
        ),
    ]
    areas = [SimpleNamespace(id="living_room", name="Living Room")]
    entities = [
        SimpleNamespace(entity_id="text.living_room_ir_remote_ir_code_to_send", domain="text", device_id="dev_ir_1", disabled_by=None, device_class=None, original_device_class=None, area_id=None),
    ]
    states = {
        "text.living_room_ir_remote_ir_code_to_send": _FakeState("text.living_room_ir_remote_ir_code_to_send", "unknown"),
    }
    hass, dev_reg, ent_reg, area_reg = _make_mock_hass(devices, entities, areas, states)
    mgr = IrBridgeManager(hass)

    with (
        patch("custom_components.rf_dashboard.ir_bridges.dr.async_get", return_value=dev_reg),
        patch("custom_components.rf_dashboard.ir_bridges.er.async_get", return_value=ent_reg),
        patch("custom_components.rf_dashboard.ir_bridges.ar.async_get", return_value=area_reg),
    ):
        res = await mgr.async_send("dev_ir_1", {"code": "BUoCEQ=="}, repeats=2, delay_ms=10)

    assert res["transport"] == "z2m_text"
    assert hass.services.async_call.await_count == 2
    hass.services.async_call.assert_awaited_with(
        "text",
        "set_value",
        {"entity_id": "text.living_room_ir_remote_ir_code_to_send", "value": "BUoCEQ=="},
        blocking=True,
    )


def test_flipper_ir_parser_raw_and_parsed_and_trimming():
    sample = """
Filetype: IR signals file
Version: 1
#
name: Power
type: parsed
protocol: NEC
address: 04 00 00 00
command: 08 00 00 00
#
name: Plus
type: raw
frequency: 38000
duty_cycle: 0.330000
data: 1293 390 1295 392 449 1225 1293 390 1295 391 450 1224 1293 7152 1293 390 1295 392 449 1225 1293 390 1295 391 450 1224 1293 7152
"""
    buttons = parse_flipper_ir_text(sample)
    assert len(buttons) == 2
    assert buttons[0]["label"] == "Power"
    assert buttons[0]["icon"] == "mdi:power"
    assert buttons[0]["signal"]["format"] == "raw_timings"
    assert len(buttons[0]["signal"]["timings"]) >= 64
    assert buttons[1]["label"] == "Plus"
    assert buttons[1]["icon"] == "mdi:plus"
    assert buttons[1]["signal"]["timings"][0] == 1293
    assert buttons[1]["signal"]["timings"][1] == -390

    # Trimming caps excessively long hold-repeat raw captures cleanly
    long_raw = [1200, 400] * 11 + [1200, 8000]
    repeated = long_raw * 20
    trimmed = trim_raw_timings(repeated, max_pulses=240)
    assert len(trimmed) <= 240
    assert trimmed[0] > 0 and trimmed[1] < 0

    enc = encode_flipper_parsed("Samsung32", "07 00 00 00", "02 00 00 00")
    assert enc is not None and len(enc[0]) >= 64


def test_smartir_broadlink_decoding():
    # Minimal valid Broadlink IR packet (0x26 header, 8 bytes payload: 4 pairs + 0x0D05 trailer)
    import base64

    pkt = bytes([0x26, 0x00, 0x0A, 0x00, 0x1D, 0x0E, 0x0E, 0x1D, 0x0E, 0x0E, 0x1D, 0x0E, 0x0D, 0x05])
    b64 = base64.b64encode(pkt).decode()
    timings = decode_broadlink_b64_to_timings(b64)
    assert timings is not None
    assert len(timings) == 8
    assert timings[0] > 0 and timings[1] < 0

    smart_json = (
        '{"manufacturer":"Dreo","supportedModels":["Solaris"],"supportedController":"Broadlink",'
        f'"commands":{{"power":"{b64}"}}}}'
    )
    parsed = parse_smartir_json(smart_json)
    assert parsed is not None
    brand, model, btns = parsed
    assert brand == "Dreo"
    assert model == "Solaris"
    assert len(btns) == 1
    assert btns[0]["signal"]["timings"] == timings


@pytest.mark.asyncio
async def test_library_upload_browse_and_delete(tmp_path):
    hass = MagicMock()
    hass.bus = MagicMock()
    hass.config = MagicMock()
    hass.config.path = lambda *parts: str(tmp_path.joinpath(*parts))

    async def _exec(fn, *args):
        return fn(*args)

    hass.async_add_executor_job = _exec

    with patch("custom_components.rf_dashboard.ir_library.Store") as store_cls:
        fake_store = MagicMock()
        fake_store.async_load = AsyncMock(return_value=None)
        fake_store.async_save = AsyncMock()
        store_cls.return_value = fake_store

        lib = IrCodeLibrary(hass)
        await lib.async_setup()

        ir_text = """
Filetype: IR signals file
Version: 1
name: Power
type: parsed
protocol: NEC
address: 04 00 00 00
command: 08 00 00 00
name: Mode
type: parsed
protocol: NEC
address: 04 00 00 00
command: 09 00 00 00
"""
        uploaded = await lib.async_upload_custom("Dreo", "OH310", "oil_heater", "dreo.ir", ir_text)
        assert uploaded["brand"] == "Dreo"
        assert uploaded["button_count"] == 2

        browse = await lib.async_browse(device_type="oil_heater", brand="Dreo", query="oh310")
        assert browse["total"] == 1
        assert browse["brands"][0]["brand"] == "Dreo"

        detail = await lib.async_get_device(uploaded["id"])
        assert len(detail["buttons"]) == 2

        assert await lib.async_delete_custom(uploaded["id"]) is True
        after = await lib.async_browse(device_type="oil_heater")
        assert after["total"] == 0


@pytest.mark.asyncio
async def test_virtual_ir_remote_entity_commands_and_power():
    remote_def = normalize_remote(
        {
            "id": "rem_heater",
            "name": "Dining Room Space Heater",
            "area": "Dining Room",
            "device_type": "oil_heater",
            "bridge_id": "bridge_1",
            "deployed": True,
            "buttons": [
                {
                    "id": "power",
                    "label": "Power",
                    "icon": "mdi:power",
                    "signal": {"timings": [9000, -4500, 560, -560], "modulation": 38000},
                },
                {
                    "id": "temp_up",
                    "label": "Heat Up",
                    "icon": "mdi:plus",
                    "signal": {"timings": [9000, -4500, 560, -1690], "modulation": 38000},
                },
            ],
        }
    )

    store = MagicMock()
    store.get_remote = MagicMock(return_value=remote_def)
    store.async_record_sent = AsyncMock()

    bridges = MagicMock()
    bridges.async_send = AsyncMock()

    ent = VirtualIrRemote("entry_1", store, bridges, remote_def)
    ent.async_write_ha_state = MagicMock()

    assert ent.unique_id == f"{DOMAIN}_remote_rem_heater"
    assert ent.device_info["identifiers"] == {(DOMAIN, "rem_heater")}
    assert ent.device_info["name"] == "Dining Room Space Heater"
    assert ent.device_info["suggested_area"] == "Dining Room"
    assert ent.extra_state_attributes["commands"] == ["Power", "Heat Up"]

    # Turn on / off / toggle should send Power signal
    await ent.async_turn_on()
    assert ent.is_on is True
    assert bridges.async_send.await_count == 1

    await ent.async_toggle()
    assert ent.is_on is False
    assert bridges.async_send.await_count == 2

    # Send command by slug ("heat_up") and label ("Heat Up")
    await ent.async_send_command(["heat_up", "Power"])
    assert bridges.async_send.await_count == 4
    assert store.async_record_sent.await_count == 4


def test_resolve_room_climate_prefers_area_entity_and_filters_outliers():
    areas = [
        SimpleNamespace(
            id="dining_room",
            name="Dining Room",
            temperature_entity_id="sensor.dining_room_smart_temperature",
            humidity_entity_id=None,
        ),
        SimpleNamespace(
            id="office",
            name="Office",
            temperature_entity_id=None,
            humidity_entity_id=None,
        ),
    ]
    devices = [
        SimpleNamespace(id="d1", area_id="office"),
    ]
    entities = [
        SimpleNamespace(
            entity_id="sensor.office_cpu_temperature",
            domain="sensor",
            device_id="d1",
            area_id="office",
            disabled_by=None,
            hidden_by=None,
            entity_category=None,
            device_class="temperature",
            original_device_class="temperature",
        ),
        SimpleNamespace(
            entity_id="sensor.office_ecobee_temperature",
            domain="sensor",
            device_id="d1",
            area_id="office",
            disabled_by=None,
            hidden_by=None,
            entity_category=None,
            device_class="temperature",
            original_device_class="temperature",
        ),
    ]
    states = {
        "sensor.dining_room_smart_temperature": _FakeState(
            "sensor.dining_room_smart_temperature",
            "68.7",
            {"unit_of_measurement": "°F", "device_class": "temperature"},
        ),
        "sensor.office_cpu_temperature": _FakeState(
            "sensor.office_cpu_temperature",
            "122.0",
            {"unit_of_measurement": "°F", "device_class": "temperature", "friendly_name": "CPU Temperature"},
        ),
        "sensor.office_ecobee_temperature": _FakeState(
            "sensor.office_ecobee_temperature",
            "71.2",
            {"unit_of_measurement": "°F", "device_class": "temperature", "friendly_name": "Ecobee Temperature"},
        ),
    }
    hass, dev_reg, ent_reg, area_reg = _make_mock_hass(devices, entities, areas, states)

    dining = _resolve_room_climate(hass, "Dining Room", area_reg, dev_reg, ent_reg)
    assert dining["temperature"] == 68.7
    assert dining["temperature_entity_id"] == "sensor.dining_room_smart_temperature"

    office = _resolve_room_climate(hass, "Office", area_reg, dev_reg, ent_reg)
    assert office["temperature"] == 71.2
    assert office["temperature_entity_id"] == "sensor.office_ecobee_temperature"


def test_trim_raw_timings_strips_dyson_held_button_repeat_tail():
    # Simulates Dyson HP01 Flipper capture: 33-pulse frame 1 + 100ms gap +
    # 33-pulse frame 2 + 13 trailing 5-pulse -50ms held-button repeat bursts (145 total)
    frame = [2220, 730] + [750, 730] * 15 + [750]  # 33 entries
    repeat_burst = [50600, 2220, 730, 750, 730, 750]  # gap + 5 entries
    bloated = frame + [101000] + frame + repeat_burst * 13
    assert len(bloated) == 145
    trimmed = trim_raw_timings(bloated)
    assert len(trimmed) == 67
    assert trimmed[33] == -101000
