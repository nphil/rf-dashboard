"""Tests for the smart-plug power link: heater state, heat level, ECO detection, sequences.

The readings mirror what Nphil's Dreo OH521 on a Third Reality plug reported on
2026-12-16 (about 119 V while heating): 1.7 W on with the display lit, 0.1-0.5 W in
standby or with the display dimmed at night, ~1420 W at H3, ~875 W at H2, and short
ramp samples such as 61 W or 592 W at the start of a heating run.
"""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from custom_components.rf_dashboard import power_link as pl
from custom_components.rf_dashboard.power_link import (
    GENERIC,
    OIL_HEATER,
    SETTLE_S,
    VERIFY_S,
    PowerLink,
    PowerModel,
    command_kind,
)


class Clock:
    def __init__(self) -> None:
        self.t = 1_000_000.0

    def __call__(self, dt: float = 0.0) -> float:
        self.t += dt
        return self.t


def _feed(model: PowerModel, clock: Clock, watts: float, after: float = 5.0) -> None:
    """A reading `after` seconds after the previous one, then let the model settle."""
    model.reading(watts, clock(after))


def _settle(model: PowerModel, clock: Clock) -> None:
    model.tick(clock(SETTLE_S + 1))


def _heater(on: bool | None = None, mode: str | None = None) -> tuple[PowerModel, Clock]:
    clock = Clock()
    model = PowerModel(OIL_HEATER, on=on, mode=mode)
    model.set_volts(119.0)
    model.set_plug("on", clock())
    return model, clock


def test_eco_run_reads_levels_and_detects_eco():
    model, clock = _heater()
    _feed(model, clock, 1.7)
    _settle(model, clock)
    assert (model.state, model.on) == ("idle", True)

    # Thermostat starts a run: ramp samples, then H3 for 10 minutes ...
    _feed(model, clock, 61.2)
    _feed(model, clock, 1357.9, after=2)
    _feed(model, clock, 1376.2, after=5)
    _settle(model, clock)
    assert (model.state, model.level) == ("heating", 3)
    assert model.mode == "eco"  # resumed heating by itself: only ECO does that

    # ... steps itself down to H2 ...
    _feed(model, clock, 857.6, after=600)
    _settle(model, clock)
    assert (model.state, model.level) == ("heating", 2)
    snap = model.snapshot()
    assert snap["level"] == "H2" and snap["level_label"] == "Medium" and snap["mode"] == "ECO"

    # ... and stops at the set temperature with the display lit: still on.
    _feed(model, clock, 1.7, after=600)
    _settle(model, clock)
    assert (model.state, model.on, model.level) == ("idle", True, None)


def test_ramp_sample_never_counts_as_a_level():
    model, clock = _heater(on=True, mode="eco")
    seen = set()
    for watts, gap in ((1.7, 5), (592.0, 30), (1374.1, 3), (1376.0, 5), (1375.0, 5)):
        model.reading(watts, clock(gap))
        seen.add(model.level)
    _settle(model, clock)
    assert model.level == 3
    assert 1 not in seen  # 592 W lasted 3 s: never reported as Low


def test_eco_holding_temperature_in_the_dark_stays_on():
    model, clock = _heater(on=True, mode="eco")
    _feed(model, clock, 875.0)
    _settle(model, clock)
    _feed(model, clock, 0.2, after=600)  # display auto-dimmed, thermostat satisfied
    _settle(model, clock)
    assert (model.state, model.on) == ("idle", True)


def test_fixed_level_mode_from_minus_press_and_off_by_panel():
    model, clock = _heater(on=True)
    _feed(model, clock, 1420.0)
    _settle(model, clock)
    model.command(command_kind("heat_down", "Decrease"), clock(60))
    _feed(model, clock, 875.0, after=2)
    _settle(model, clock)
    assert (model.level, model.mode) == (2, "h2")

    # H1-H3 never pause, so dropping to standby power means it was switched off.
    _feed(model, clock, 0.2, after=900)
    _settle(model, clock)
    assert (model.state, model.on) == ("standby", False)


def test_mode_press_forgets_the_mode():
    model, clock = _heater(on=True, mode="h3")
    model.command("mode", clock())
    assert model.mode is None


def test_power_press_turns_off_and_confirms_from_the_plug():
    model, clock = _heater(on=True, mode="eco")
    _feed(model, clock, 1420.0)
    _settle(model, clock)
    model.command("power", clock(5))
    assert (model.state, model.on, model.confirmed) == ("standby", False, False)
    _feed(model, clock, 0.1, after=2)
    _settle(model, clock)
    assert (model.state, model.on, model.confirmed) == ("standby", False, True)
    model.tick(clock(VERIFY_S))
    assert model.ir_missed is False


def test_power_press_that_never_arrived_is_caught():
    model, clock = _heater(on=True, mode="h3")
    _feed(model, clock, 1420.0)
    _settle(model, clock)
    model.command("power", clock(5))
    assert model.on is False
    for _ in range(5):
        _feed(model, clock, 1421.0)  # still heating: same reading class
    model.tick(clock(VERIFY_S))
    assert (model.state, model.on, model.level, model.ir_missed) == ("heating", True, 3, True)


def test_switched_on_heater_dimming_its_display_is_not_read_as_off():
    model, clock = _heater(on=False)
    _feed(model, clock, 0.1)
    _settle(model, clock)
    model.command("power", clock(30))
    assert (model.state, model.on) == ("idle", True)
    _feed(model, clock, 1.8, after=1)  # display lights up
    _feed(model, clock, 0.3, after=11)  # ... and dims in the dark room
    _settle(model, clock)
    model.tick(clock(VERIFY_S))
    assert (model.state, model.on) == ("idle", True)


def test_plug_cut_is_off_and_restore_boots_to_standby():
    model, clock = _heater(on=True, mode="eco")
    _feed(model, clock, 1420.0)
    _settle(model, clock)
    model.set_plug("off", clock(5))
    _feed(model, clock, 0.0, after=1)
    _settle(model, clock)
    assert (model.state, model.on) == ("cut", False)
    model.set_plug("on", clock(60))
    _feed(model, clock, 0.1, after=2)
    _settle(model, clock)
    assert (model.state, model.on) == ("standby", False)
    assert model.mode == "eco"  # the heater keeps its mode across power cuts


def test_low_voltage_reading_still_maps_to_the_right_level():
    model, clock = _heater(on=True)
    model.set_volts(122.4)
    _feed(model, clock, 601.9)
    _settle(model, clock)
    assert model.level == 1


def test_generic_device_on_off_from_power():
    clock = Clock()
    model = PowerModel(GENERIC)
    model.set_plug("on", clock())
    _feed(model, clock, 85.0)
    _settle(model, clock)
    assert (model.state, model.on) == ("running", True)
    _feed(model, clock, 0.4)
    _settle(model, clock)
    assert (model.state, model.on) == ("standby", False)


@pytest.mark.parametrize(
    ("button_id", "label", "kind"),
    [
        ("power", "Power", "power"),
        ("heat_up", "Increase", "up"),
        ("heat_down", "Decrease", "down"),
        ("heat_down", "Heat −", "down"),
        ("mode", "Mode", "mode"),
        ("timer", "Timer", "other"),
        ("display", "Display", "other"),
    ],
)
def test_command_kind(button_id, label, kind):
    assert command_kind(button_id, label) == kind


def _link(cuts_power: bool, plug_state: str):
    hass = MagicMock()
    states = {"switch.heater_plug": SimpleNamespace(state=plug_state)}
    hass.states.get = lambda eid: states.get(eid)
    calls: list[str] = []

    async def _service(domain, service, data, blocking=False):
        calls.append(f"{domain}.{service}")
        states["switch.heater_plug"] = SimpleNamespace(state="on" if service == "turn_on" else "off")

    hass.services.async_call = AsyncMock(side_effect=_service)
    manager = MagicMock()

    async def _power(_rid):
        calls.append("ir.power")

    manager.async_send_power = AsyncMock(side_effect=_power)
    remote = {
        "id": "rem_heater",
        "device_type": "oil_heater",
        "plug_entity_id": "switch.heater_plug",
        "plug_cuts_power": cuts_power,
    }
    with patch.object(
        pl,
        "resolve_plug_entities",
        return_value={"switch": "switch.heater_plug", "power": None, "voltage": None, "energy": None, "name": "Plug"},
    ):
        link = PowerLink(hass, manager, remote, {"on": plug_state == "on", "mode": "eco"})
    link.model.set_plug(plug_state, 0.0)
    return link, calls


async def test_turn_off_presses_power_then_cuts_the_plug(monkeypatch):
    monkeypatch.setattr(pl, "GRACE_S", 0)
    link, calls = _link(cuts_power=True, plug_state="on")
    await link.async_turn_off()
    assert calls == ["ir.power", "switch.turn_off"]


async def test_turn_off_ir_only_when_cutting_is_disabled():
    link, calls = _link(cuts_power=False, plug_state="on")
    await link.async_turn_off()
    assert calls == ["ir.power"]


async def test_turn_on_restores_the_plug_then_presses_power(monkeypatch):
    monkeypatch.setattr(pl, "BOOT_S", 0)
    link, calls = _link(cuts_power=True, plug_state="off")
    await link.async_turn_on()
    assert calls == ["switch.turn_on", "ir.power"]
