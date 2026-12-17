"""Smart-plug power link for virtual IR remotes.

A remote can be linked to a smart plug that measures power. The plug then:

* gives the remote a real on/off state instead of a guess,
* tells which heat level an oil heater is running at (from the watts drawn),
* recognises ECO (thermostat) mode, which steps its own power up and down,
* and is a guaranteed off: turning the device off can also cut power at the plug,
  so it is off even when the IR signal never reached it.

`PowerModel` is the pure state machine (no Home Assistant objects, fully unit
tested). `PowerLink` feeds it from the plug's entities and runs the on/off
sequences. `PowerLinkManager` owns one link per remote that has a plug.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime, timezone
import logging
import math
import re
import time
from typing import Any

from homeassistant.const import STATE_OFF, STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, HomeAssistant, State, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.storage import Store

_LOGGER = logging.getLogger(__name__)

NOMINAL_VOLTS = 120.0
# A reading's class (dark / lit / heating at level N) must hold this long before it
# counts. Ramp-up and ramp-down samples (61 W, 592 W, 1150 W ...) last a few seconds.
SETTLE_S = 10.0
# A change that starts this soon after a button press was caused by that press.
COMMAND_WINDOW_S = 25.0
# After Power, re-check this long later whether the device actually reacted.
VERIFY_S = 20.0
# Wait after the plug switches on before sending Power (the heater boots to standby).
BOOT_S = 4.0
# Gap between the IR Power press and cutting the plug, so the heater stops cleanly.
GRACE_S = 3.0
# How long to wait for the plug to report a new switch state.
SWITCH_TIMEOUT_S = 12.0


@dataclass(frozen=True)
class HeatLevel:
    """One fixed heat level of a heater."""

    level: int
    code: str
    label: str
    watts: float  # nameplate watts at NOMINAL_VOLTS


@dataclass(frozen=True)
class PowerProfile:
    """How to read a device's power draw."""

    kind: str  # "heater" | "generic"
    lit_min_w: float  # at or above: the device is on (heater: display lit)
    heat_min_w: float = 0.0  # heater: at or above, an element is heating
    levels: tuple[HeatLevel, ...] = ()


# Dreo OH521 and similar oil radiators: H1 600 W, H2 900 W, H3 1500 W, plus ECO, which
# picks one of those levels itself and stops heating at the set temperature. Measured on
# nphil's unit at ~119 V: 580 / 860 / 1420 W heating, 1.5-2 W on with the display lit,
# 0.1-0.5 W in standby or on with the display auto-dimmed in a dark room.
OIL_HEATER = PowerProfile(
    kind="heater",
    lit_min_w=1.0,
    heat_min_w=250.0,
    levels=(
        HeatLevel(1, "H1", "Low", 600.0),
        HeatLevel(2, "H2", "Medium", 900.0),
        HeatLevel(3, "H3", "High", 1500.0),
    ),
)
GENERIC = PowerProfile(kind="generic", lit_min_w=5.0)

MODE_LABELS = {"eco": "ECO", "h1": "H1", "h2": "H2", "h3": "H3"}


def profile_for(device_type: str | None) -> PowerProfile:
    """Pick the power profile for a remote's device type."""
    return OIL_HEATER if device_type == "oil_heater" else GENERIC


def command_kind(button_id: str | None, label: str | None) -> str:
    """Classify a remote button by what it does to a heater."""
    hay = f"{button_id or ''} {label or ''}".lower()
    tokens = set(re.split(r"[^a-z0-9]+", hay))
    if "power" in hay or "pwr" in tokens:
        return "power"
    if "mode" in tokens:
        return "mode"
    if "+" in hay or tokens & {"up", "increase", "plus", "warmer", "higher"}:
        return "up"
    if re.search(r"[-−]", hay) or tokens & {"down", "decrease", "minus", "cooler", "lower"}:
        return "down"
    return "other"


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(text or "").strip().lower()).strip("_")


def find_power_button(remote: dict[str, Any], prefer: str) -> dict[str, Any] | None:
    """Locate a learned On, Off or Power-toggle button ("on", "off" or "toggle")."""
    buttons = [
        b for b in remote.get("buttons", []) if b.get("kind") != "divider" and b.get("signal")
    ]
    exact_names = {
        "on": ("power_on", "turn_on", "on"),
        "off": ("power_off", "turn_off", "off"),
    }.get(prefer, ("power", "pwr", "standby"))
    for target in exact_names:
        for b in buttons:
            if _slug(b.get("id") or "") == target or _slug(b.get("label") or "") == target:
                return b
    for b in buttons:
        lbl = _slug(b.get("label") or "")
        bid = _slug(b.get("id") or "")
        if "power" in lbl or "power" in bid or bid == "pwr":
            return b
    return None


def _iso(ts: float | None) -> str | None:
    if ts is None:
        return None
    return datetime.fromtimestamp(ts, timezone.utc).isoformat()


class PowerModel:
    """Turns a plug's switch state and watt readings into the device's real state.

    States: ``cut`` (plug off), ``standby`` (plug on, device off), ``idle`` (heater on,
    not heating: ECO holding temperature), ``heating`` (heater element on, ``level``
    1-3), ``running`` (generic device on), ``unknown`` (nothing measured yet).

    The ambiguous case is a heater drawing under 1 W: that is standby, but also an ECO
    heater holding temperature with its display auto-dimmed in a dark room. It is
    resolved from history: after our own Power press it is standby; in a fixed H1-H3
    mode (which never pauses) it is standby; otherwise the heater is still on.
    """

    def __init__(
        self,
        profile: PowerProfile,
        *,
        on: bool | None = None,
        mode: str | None = None,
    ) -> None:
        self.profile = profile
        self.plug = "unknown"  # on | off | offline | unknown
        self.on = on
        self.state = "unknown" if on is None else (self._on_state() if on else "standby")
        self.confirmed = False
        self.level: int | None = None
        self.mode = mode if mode in MODE_LABELS else None
        self.watts: float | None = None
        self.volts: float | None = None
        self.since: float | None = None
        self.ir_missed = False
        self._cls: tuple[str, int | None] | None = None
        self._cls_since = 0.0
        self._committed: tuple[str, int | None] | None = None
        self._cmd: tuple[str, float] | None = None
        self._verify_at: float | None = None

    @property
    def is_heater(self) -> bool:
        return self.profile.kind == "heater"

    def _on_state(self) -> str:
        return "idle" if self.is_heater else "running"

    # ---- inputs -------------------------------------------------------------------

    def set_plug(self, plug: str, now: float) -> bool:
        """Feed the plug's switch state: ``on``, ``off`` or ``offline``."""
        before = self._key()
        was = self.plug
        self.plug = plug
        if plug == "off":
            self._verify_at = None
            self._set("cut", False, None, now, confirmed=True)
        elif plug == "on" and was == "off":
            # Power just came back: the heater boots into standby.
            self._set("standby", False, None, now, confirmed=True)
            self._committed = None
        return self._key() != before

    def set_volts(self, volts: float) -> None:
        if 80.0 <= volts <= 280.0:
            self.volts = volts

    def reading(self, watts: float, now: float) -> bool:
        """Feed a power reading in watts. Returns True when the state changed."""
        self.watts = watts
        cls = self._classify(watts)
        if cls != self._cls:
            self._cls, self._cls_since = cls, now
        return self.tick(now)

    def command(self, kind: str, now: float) -> bool:
        """Note an IR button press (``power``, ``mode``, ``up``, ``down``, ``other``).

        A Power press is stored as ``power_on`` or ``power_off`` (what it was meant to
        do), so a heater that dims its display just after being switched on is not
        mistaken for one being switched off.
        """
        before = self._key()
        if kind == "mode":
            self.mode = None
        if kind != "power" or self.plug == "off":
            self._cmd = (kind, now)
            return self._key() != before
        self.ir_missed = False
        if self.on:
            self._cmd = ("power_off", now)
            self._set("standby", False, None, now, confirmed=False)
        else:
            self._cmd = ("power_on", now)
            self._set(self._on_state(), True, None, now, confirmed=False)
        self._verify_at = now + VERIFY_S
        return self._key() != before

    def tick(self, now: float) -> bool:
        """Commit settled readings and run pending checks. Returns True on change."""
        before = self._key()
        if (
            self._cls is not None
            and self._cls != self._committed
            and now - self._cls_since >= SETTLE_S
        ):
            self._commit(self._cls, now)
        if self._verify_at is not None and now >= self._verify_at:
            self._verify_at = None
            self._verify(now)
        return self._key() != before

    def next_deadline(self) -> float | None:
        """When `tick` next has work to do (epoch seconds), or None."""
        times = []
        if self._cls is not None and self._cls != self._committed:
            times.append(self._cls_since + SETTLE_S)
        if self._verify_at is not None:
            times.append(self._verify_at)
        return min(times) if times else None

    # ---- logic --------------------------------------------------------------------

    def _classify(self, watts: float) -> tuple[str, int | None]:
        p = self.profile
        if self.is_heater and watts >= p.heat_min_w:
            return ("heat", self._level_for(watts))
        if watts >= p.lit_min_w:
            return ("lit", None)
        return ("dark", None)

    def _level_for(self, watts: float) -> int:
        volts = self.volts
        # Resistive load: watts scale with volts squared. Normalise to the nameplate.
        norm = watts * (NOMINAL_VOLTS / volts) ** 2 if volts and 90 <= volts <= 140 else watts
        levels = self.profile.levels
        best = levels[0]
        for low, high in zip(levels, levels[1:]):
            if norm >= math.sqrt(low.watts * high.watts):
                best = high
        return best.level

    def _command_for_change(self) -> str | None:
        """The button press that caused the reading change being committed, if any."""
        if self._cmd is None:
            return None
        kind, at = self._cmd
        if -2.0 <= self._cls_since - at <= COMMAND_WINDOW_S:
            return kind
        return None

    def _commit(self, cls: tuple[str, int | None], now: float) -> None:
        self._committed = cls
        if self.plug == "off":
            return
        kind, level = cls
        prev_state, prev_level = self.state, self.level
        cmd = self._command_for_change()

        if not self.is_heater:
            if kind == "dark":
                self._set("standby", False, None, now, confirmed=True)
            else:
                self._set("running", True, None, now, confirmed=True)
            return

        if kind == "heat":
            if prev_state == "heating" and prev_level != level:
                if cmd in ("up", "down"):
                    self.mode = f"h{level}"  # +/- moves the level only in fixed modes
                elif cmd is None:
                    self.mode = "eco"  # only ECO changes its own level
            elif prev_state == "idle" and self.on and cmd is None:
                self.mode = "eco"  # thermostat resumed heating by itself
            self._set("heating", True, level, now, confirmed=True)
            return

        if kind == "lit":
            if prev_state == "heating" and cmd is None:
                self.mode = "eco"  # on but stopped heating: only ECO pauses
            self._set("idle", True, None, now, confirmed=True)
            return

        # dark: standby, or ECO holding temperature with the display dimmed
        if cmd == "power_off" or not self.on or self.mode in ("h1", "h2", "h3"):
            self._set("standby", False, None, now, confirmed=cmd == "power_off")
        else:
            self._set("idle", True, None, now, confirmed=self.confirmed)

    def _verify(self, now: float) -> None:
        """After a Power press: catch a device that ignored it."""
        if self._cmd is None or self._cls is None:
            return
        at = self._cmd[1]
        unchanged = self._cls_since < at  # reading class has not moved since the press
        if not unchanged:
            return
        kind, level = self._cls
        if self.on is False and kind in ("heat", "lit"):
            self.ir_missed = True
            if kind == "heat":
                self._set("heating", True, level, now, confirmed=True)
            else:
                self._set(self._on_state(), True, None, now, confirmed=True)
        elif self.on and kind == "dark" and not self.is_heater:
            # A heater may sit dark while ECO holds temperature; other devices may not.
            self.ir_missed = True
            self._set("standby", False, None, now, confirmed=True)

    def _set(
        self, state: str, on: bool, level: int | None, now: float, *, confirmed: bool
    ) -> None:
        if state != self.state or on != self.on or level != self.level:
            self.since = now
        self.state, self.on, self.level, self.confirmed = state, on, level, confirmed

    def _key(self) -> tuple:
        return (
            self.state, self.on, self.level, self.mode, self.confirmed, self.plug, self.ir_missed
        )

    # ---- output -------------------------------------------------------------------

    def snapshot(self) -> dict[str, Any]:
        """State for the remote entity and the card (no raw watts: they change often)."""
        lvl = next((x for x in self.profile.levels if x.level == self.level), None)
        return {
            "profile": self.profile.kind,
            "state": self.state,
            "on": self.on,
            "confirmed": self.confirmed,
            "plug": self.plug,
            "level": lvl.code if lvl else None,
            "level_label": lvl.label if lvl else None,
            "level_watts": lvl.watts if lvl else None,
            "mode": MODE_LABELS.get(self.mode) if self.mode else None,
            "since": _iso(self.since),
            "ir_missed": self.ir_missed,
        }


def _float_state(state: State | None) -> float | None:
    if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN, ""):
        return None
    try:
        return float(state.state)
    except (TypeError, ValueError):
        return None


def _plug_state(state: State | None) -> str:
    if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
        return "offline"
    return "on" if state.state == STATE_ON else "off" if state.state == STATE_OFF else "offline"


def resolve_plug_entities(hass: HomeAssistant, switch_entity_id: str) -> dict[str, str | None]:
    """Find the power, voltage and energy sensors on the same device as a plug switch."""
    found: dict[str, str | None] = {
        "switch": switch_entity_id,
        "power": None,
        "voltage": None,
        "energy": None,
        "name": None,
    }
    ent_reg = er.async_get(hass)
    entry = ent_reg.async_get(switch_entity_id)
    if entry is None or not entry.device_id:
        return found
    dev = dr.async_get(hass).async_get(entry.device_id)
    if dev is not None:
        found["name"] = dev.name_by_user or dev.name
    for ent in er.async_entries_for_device(ent_reg, entry.device_id):
        if ent.domain != "sensor" or ent.disabled_by is not None:
            continue
        dc = ent.device_class or ent.original_device_class
        if dc in ("power", "voltage", "energy") and found[dc] is None:
            found[dc] = ent.entity_id
    return found


def list_plug_candidates(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Switches whose device also measures power: the plugs a remote can link to."""
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    power_devices: dict[str, str] = {}
    for ent in ent_reg.entities.values():
        if ent.domain != "sensor" or ent.disabled_by is not None or not ent.device_id:
            continue
        if (ent.device_class or ent.original_device_class) == "power":
            power_devices.setdefault(ent.device_id, ent.entity_id)
    out: list[dict[str, Any]] = []
    for ent in ent_reg.entities.values():
        if ent.domain != "switch" or ent.disabled_by is not None or ent.entity_category:
            continue
        if ent.device_id not in power_devices:
            continue
        dev = dev_reg.async_get(ent.device_id)
        st = hass.states.get(ent.entity_id)
        name = (st.attributes.get("friendly_name") if st else None) or (
            dev.name_by_user or dev.name if dev else ent.entity_id
        )
        out.append(
            {
                "entity_id": ent.entity_id,
                "name": name,
                "power_entity_id": power_devices[ent.device_id],
                "area_id": ent.area_id or (dev.area_id if dev else None),
            }
        )
    out.sort(key=lambda x: str(x["name"]).lower())
    return out


class PowerLink:
    """Runs one remote's plug link inside Home Assistant."""

    def __init__(
        self,
        hass: HomeAssistant,
        manager: PowerLinkManager,
        remote: dict[str, Any],
        saved: dict[str, Any] | None,
    ) -> None:
        self.hass = hass
        self._manager = manager
        self.remote_id: str = remote["id"]
        self.config_key = (
            remote.get("plug_entity_id"),
            remote.get("device_type"),
        )
        self.cuts_power: bool = bool(remote.get("plug_cuts_power", True))
        self.entities = resolve_plug_entities(hass, remote["plug_entity_id"])
        saved = saved or {}
        self.model = PowerModel(
            profile_for(remote.get("device_type")), on=saved.get("on"), mode=saved.get("mode")
        )
        self._unsub: Callable[[], None] | None = None
        self._timer: Callable[[], None] | None = None
        self._lock = asyncio.Lock()
        self._last_snapshot: dict[str, Any] | None = None

    @property
    def switch_entity_id(self) -> str:
        return str(self.entities["switch"])

    def describe(self) -> dict[str, Any]:
        """Entities and live state for the card."""
        return {
            "switch_entity_id": self.entities["switch"],
            "power_entity_id": self.entities["power"],
            "voltage_entity_id": self.entities["voltage"],
            "energy_entity_id": self.entities["energy"],
            "plug_name": self.entities["name"],
            "cuts_power": self.cuts_power,
            **self.model.snapshot(),
        }

    @callback
    def async_start(self) -> None:
        now = time.time()
        if (v := _float_state(self.hass.states.get(self.entities["voltage"] or ""))) is not None:
            self.model.set_volts(v)
        self.model.set_plug(_plug_state(self.hass.states.get(self.switch_entity_id)), now)
        if (w := _float_state(self.hass.states.get(self.entities["power"] or ""))) is not None:
            # The current reading has already been there a while: count it as settled.
            self.model.reading(w, now - SETTLE_S - 1.0)
            self.model.tick(now)
        tracked = [e for e in (self.switch_entity_id, self.entities["power"], self.entities["voltage"]) if e]
        self._unsub = async_track_state_change_event(self.hass, tracked, self._on_state_event)
        self._changed()

    @callback
    def async_stop(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None
        if self._timer:
            self._timer()
            self._timer = None

    @callback
    def _on_state_event(self, event: Event) -> None:
        eid = event.data["entity_id"]
        new = event.data.get("new_state")
        now = time.time()
        if eid == self.switch_entity_id:
            self.model.set_plug(_plug_state(new), now)
        elif eid == self.entities["voltage"]:
            if (v := _float_state(new)) is not None:
                self.model.set_volts(v)
            return
        elif eid == self.entities["power"]:
            if (w := _float_state(new)) is None:
                return
            self.model.reading(w, now)
        self._changed()

    @callback
    def note_command(self, button_id: str, label: str) -> None:
        self.model.command(command_kind(button_id, label), time.time())
        self._changed()

    @callback
    def _on_timer(self, _now: Any) -> None:
        self._timer = None
        self.model.tick(time.time())
        self._changed()

    @callback
    def _changed(self) -> None:
        """Reschedule the settle timer; tell listeners when the snapshot moved."""
        if self._timer:
            self._timer()
            self._timer = None
        deadline = self.model.next_deadline()
        if deadline is not None:
            self._timer = async_call_later(
                self.hass, max(0.05, deadline - time.time() + 0.05), self._on_timer
            )
        snap = self.model.snapshot()
        if snap != self._last_snapshot:
            self._last_snapshot = snap
            self._manager.remember(self.remote_id, self.model.on, self.model.mode)
            self._manager.notify(self.remote_id)

    # ---- actions ------------------------------------------------------------------

    async def _switch(self, turn_on: bool) -> None:
        target = STATE_ON if turn_on else STATE_OFF
        await self.hass.services.async_call(
            "switch",
            "turn_on" if turn_on else "turn_off",
            {"entity_id": self.switch_entity_id},
            blocking=True,
        )
        loop = asyncio.get_running_loop()
        deadline = loop.time() + SWITCH_TIMEOUT_S
        while loop.time() < deadline:
            st = self.hass.states.get(self.switch_entity_id)
            if st is not None and st.state == target:
                return
            await asyncio.sleep(0.25)
        raise HomeAssistantError(
            f"The smart plug did not switch {'on' if turn_on else 'off'}."
        )

    async def async_turn_on(self) -> None:
        """Restore power at the plug if needed, then press Power."""
        async with self._lock:
            if self.model.on and self.model.plug == "on":
                return
            if self.model.plug != "on":
                await self._switch(True)
                await asyncio.sleep(BOOT_S)
            await self._manager.async_send_power(self.remote_id)

    async def async_turn_off(self) -> None:
        """Press Power, then cut the plug (unless the remote is set to IR only)."""
        async with self._lock:
            if not self.cuts_power:
                if self.model.on is False:
                    return
                await self._manager.async_send_power(self.remote_id)
                return
            if self.model.plug == "off":
                return
            if self.model.on and self.model.plug == "on":
                try:
                    await self._manager.async_send_power(self.remote_id)
                    await asyncio.sleep(GRACE_S)
                except HomeAssistantError as err:
                    _LOGGER.debug("Power press before plug cut failed: %s", err)
            await self._switch(False)

    async def async_set_plug(self, turn_on: bool) -> None:
        """Switch the plug only (Cut power / Restore power on the card)."""
        async with self._lock:
            await self._switch(turn_on)


class PowerLinkManager:
    """Keeps one `PowerLink` per remote that has a smart plug."""

    def __init__(
        self,
        hass: HomeAssistant,
        store: Any,
        send_button: Callable[[dict[str, Any], dict[str, Any]], Awaitable[None]],
    ) -> None:
        self.hass = hass
        self._store = store
        self._send_button = send_button
        self._links: dict[str, PowerLink] = {}
        self._listeners: dict[str, list[Callable[[], None]]] = {}
        self._persist: Store[dict[str, Any]] = Store(hass, 1, "rf_dashboard.power_links")
        self._saved: dict[str, dict[str, Any]] = {}
        self._unsubs: list[Callable[[], None]] = []

    async def async_setup(self) -> None:
        data = await self._persist.async_load()
        self._saved = data if isinstance(data, dict) else {}
        self.sync()
        self._unsubs.append(self._store.add_listener(self.sync))
        self._unsubs.append(self._store.add_sent_listener(self._on_sent))

    @callback
    def async_unload(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        for link in self._links.values():
            link.async_stop()
        self._links.clear()

    @callback
    def sync(self) -> None:
        """Create, rebuild or drop links to match the saved remotes."""
        wanted = {r["id"]: r for r in self._store.list_remotes() if r.get("plug_entity_id")}
        for rid in [rid for rid in self._links if rid not in wanted]:
            self._links.pop(rid).async_stop()
            self._saved.pop(rid, None)
            self.notify(rid)
        for rid, remote in wanted.items():
            link = self._links.get(rid)
            key = (remote.get("plug_entity_id"), remote.get("device_type"))
            if link is not None and link.config_key == key:
                link.cuts_power = bool(remote.get("plug_cuts_power", True))
                continue
            if link is not None:
                link.async_stop()
            link = PowerLink(self.hass, self, remote, self._saved.get(rid))
            self._links[rid] = link
            link.async_start()

    def get(self, remote_id: str) -> PowerLink | None:
        return self._links.get(remote_id)

    def require(self, remote_id: str) -> PowerLink:
        link = self._links.get(remote_id)
        if link is None:
            raise HomeAssistantError("This remote has no smart plug linked.")
        return link

    @callback
    def add_listener(self, remote_id: str, cb: Callable[[], None]) -> Callable[[], None]:
        self._listeners.setdefault(remote_id, []).append(cb)

        def _remove() -> None:
            if cb in self._listeners.get(remote_id, []):
                self._listeners[remote_id].remove(cb)

        return _remove

    @callback
    def notify(self, remote_id: str) -> None:
        """Tell the remote's listeners, then the "*" listeners (the cards' subscription)."""
        for cb in [*self._listeners.get(remote_id, []), *self._listeners.get("*", [])]:
            cb()

    @callback
    def remember(self, remote_id: str, on: bool | None, mode: str | None) -> None:
        """Keep on/off and the detected mode across restarts (the heater remembers its mode)."""
        if self._saved.get(remote_id) == {"on": on, "mode": mode}:
            return
        self._saved[remote_id] = {"on": on, "mode": mode}
        self._persist.async_delay_save(lambda: dict(self._saved), 10.0)

    @callback
    def _on_sent(self, remote_id: str, button_id: str, label: str) -> None:
        if link := self._links.get(remote_id):
            link.note_command(button_id, label)

    async def async_send_power(self, remote_id: str) -> None:
        remote = self._store.get_remote(remote_id)
        if remote is None:
            raise HomeAssistantError(f"Remote '{remote_id}' was not found.")
        button = find_power_button(remote, "toggle")
        if button is None:
            raise HomeAssistantError(f"{remote['name']} does not have a learned Power button.")
        await self._send_button(remote, button)
