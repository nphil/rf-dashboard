"""Local IR code database: Flipper-IRDB, SmartIR, and user-uploaded custom codes.

Downloads and indexes upstream GitHub repositories into a compact SQLite database
under `<config>/rf_dashboard_irdb/irdb.sqlite3` so browsing 9,000+ remotes is
instant (<5ms), works completely offline once synced, and updates automatically
on a configurable schedule (only downloading when upstream commits change).
"""

from __future__ import annotations

import asyncio
import base64
from datetime import datetime, timezone
import io
import json
import logging
from pathlib import Path
import re
import sqlite3
import tarfile
from typing import Any
from urllib.request import Request, urlopen

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store

from .const import DEFAULT_MODULATION_HZ, DOMAIN

_LOGGER = logging.getLogger(__name__)

LIBRARY_DIR_NAME = "rf_dashboard_irdb"
LIBRARY_DB_FILE = "irdb.sqlite3"
LIBRARY_SETTINGS_KEY = f"{DOMAIN}.ir_library_settings"
LIBRARY_SETTINGS_VERSION = 1
EVENT_LIBRARY_UPDATED = f"{DOMAIN}_ir_library_updated"

SOURCES_CONFIG: list[dict[str, str]] = [
    {
        "id": "flipper_irdb",
        "name": "Flipper-IRDB",
        "repo": "Lucaslhm/Flipper-IRDB",
        "branch": "main",
        "description": "Community IR library (9,000+ remotes across heaters, fans, ACs, TVs, audio, lights)",
    },
    {
        "id": "smartir",
        "name": "SmartIR",
        "repo": "smartHomeHub/SmartIR",
        "branch": "master",
        "description": "Home Assistant SmartIR climate, fan, light, and media player codes",
    },
]

# Maps Flipper-IRDB top-level folders (and SmartIR folders) to RF Dashboard device_types.
CATEGORY_TO_DEVICE_TYPE: dict[str, str] = {
    "heaters": "oil_heater",
    "acs": "ac",
    "climate": "ac",
    "fans": "tower_fan",
    "fan": "tower_fan",
    "air_purifiers": "air_purifier",
    "humidifiers": "humidifier",
    "fireplaces": "fireplace",
    "tvs": "tv",
    "monitors": "tv",
    "tv_tuner": "tv",
    "projectors": "projector",
    "soundbars": "soundbar",
    "speakers": "soundbar",
    "audio_and_video_receivers": "avr",
    "cd_players": "avr",
    "head_units": "avr",
    "streaming_devices": "media_box",
    "media_player": "media_box",
    "cable_boxes": "media_box",
    "blu-ray": "media_box",
    "dvd_players": "media_box",
    "dvb-t": "media_box",
    "led_lighting": "led_strip",
    "light": "led_strip",
    "lights": "led_strip",
    "lighting": "led_strip",
    "candles": "candles",
    "blinds": "blinds",
    "shades": "blinds",
    "vacuum_cleaners": "vacuum",
    "vacuums": "vacuum",
}

_ICON_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(power|pwr|on_off|standby)\b", re.I), "mdi:power"),
    (re.compile(r"\b(mute|silent|beep)\b", re.I), "mdi:volume-off"),
    (re.compile(r"(vol.*(\+|up)|volume.*up)", re.I), "mdi:volume-plus"),
    (re.compile(r"(vol.*(-|dn|down)|volume.*down)", re.I), "mdi:volume-minus"),
    (re.compile(r"(temp.*(\+|up)|heat.*up|warmer)", re.I), "mdi:thermometer-plus"),
    (re.compile(r"(temp.*(-|dn|down)|cool.*down|cooler)", re.I), "mdi:thermometer-minus"),
    (re.compile(r"(speed.*(\+|up)|fan.*up)", re.I), "mdi:fan-plus"),
    (re.compile(r"(speed.*(-|dn|down)|fan.*down)", re.I), "mdi:fan-minus"),
    (re.compile(r"\b(plus|up|inc|increase)\b|\+$", re.I), "mdi:plus"),
    (re.compile(r"\b(minus|down|dec|decrease)\b|-$", re.I), "mdi:minus"),
    (re.compile(r"\b(timer|clock|schedule)\b", re.I), "mdi:clock-outline"),
    (re.compile(r"\b(light|led|display|lamp|bright)\b", re.I), "mdi:lightbulb-outline"),
    (re.compile(r"\b(osc|oscillate|swing|rotate|sweep)\b", re.I), "mdi:arrow-left-right"),
    (re.compile(r"\b(mode|eco|heat|warm)\b", re.I), "mdi:heat-wave"),
    (re.compile(r"\b(cool|snow|cold)\b", re.I), "mdi:snowflake"),
    (re.compile(r"\b(fan|wind|breeze|speed)\b", re.I), "mdi:fan"),
    (re.compile(r"\b(sleep|night)\b", re.I), "mdi:sleep"),
    (re.compile(r"\b(home)\b", re.I), "mdi:home-outline"),
    (re.compile(r"\b(back|return|exit)\b", re.I), "mdi:arrow-left"),
    (re.compile(r"\b(menu|settings|setup)\b", re.I), "mdi:menu"),
    (re.compile(r"\b(input|source|hdmi|av)\b", re.I), "mdi:import"),
    (re.compile(r"\b(play|pause)\b", re.I), "mdi:play-pause"),
    (re.compile(r"\b(ok|enter|select)\b", re.I), "mdi:check-circle-outline"),
    (re.compile(r"\b(ch.*(\+|up)|chan.*up)\b", re.I), "mdi:chevron-up"),
    (re.compile(r"\b(ch.*(-|dn|down)|chan.*down)\b", re.I), "mdi:chevron-down"),
    (re.compile(r"\b(left)\b", re.I), "mdi:chevron-left"),
    (re.compile(r"\b(right)\b", re.I), "mdi:chevron-right"),
    (re.compile(r"\b(off)\b", re.I), "mdi:power-off"),
    (re.compile(r"\b(on)\b", re.I), "mdi:power-on"),
]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def guess_button_icon(name: str) -> str:
    """Pick a fitting MDI icon for a library button name."""
    for pat, ic in _ICON_RULES:
        if pat.search(name):
            return ic
    return "mdi:gesture-tap-button"


def prettify_label(name: str) -> str:
    """Convert raw Flipper/SmartIR key names (e.g. 'Temp_up', 'Vol_dn') into clean labels."""
    text = re.sub(r"[_-]+", " ", str(name or "").strip()).strip()
    if not text:
        return "Button"
    if text.isupper() and len(text) > 4:
        text = text.title()
    return text[:42]


def trim_raw_timings(raw_values: list[int], max_pulses: int = 240) -> list[int]:
    """Normalize unsigned/signed microsecond timings and trim bloated hold-repeats.

    Many Flipper raw captures accidentally hold the button down for 0.5-2 seconds,
    appending short held-button repeat bursts (e.g. NEC 3-pulse repeats or Dyson
    5-pulse -50ms repeats) or 3-15 duplicate frames. Stripping hold-repeat tails
    ensures one UI tap always steps volume/speed/temperature by exactly one step.
    """
    cleaned = [int(abs(x)) for x in raw_values if int(abs(x)) > 0]
    if not cleaned:
        return []

    # 1. Split into frames on long inter-frame space gaps (>= 20 ms at odd indices).
    long_gaps = [i for i in range(1, len(cleaned), 2) if cleaned[i] >= 20_000]
    if long_gaps:
        frames: list[tuple[int, int]] = []
        start = 0
        for g in long_gaps:
            frames.append((start, g))  # [start, g) is the pulse/space frame before gap g
            start = g + 1
        if start < len(cleaned):
            frames.append((start, len(cleaned)))

        first_len = frames[0][1] - frames[0][0]
        if first_len >= 15 and len(frames) >= 2:
            # Drop trailing short "button held" repeat bursts (<= 9 pulses each)
            # that follow full data frames (e.g. Dyson 5-pulse or NEC 3-pulse repeats).
            kept_end_idx = len(frames)
            while kept_end_idx > 1:
                f_start, f_end = frames[kept_end_idx - 1]
                if (f_end - f_start) <= 9:
                    kept_end_idx -= 1
                else:
                    break

            # Cap multi-frame held captures at 2 complete frames (supports protocols
            # like Dyson/Sony that send a 2-frame pair while preventing multi-jumps).
            if kept_end_idx > 2:
                kept_end_idx = 2

            cut_end = frames[kept_end_idx - 1][1]
            if cut_end >= 12:
                cleaned = cleaned[:cut_end]

    # 2. Enforce hard max_pulses budget for Zigbee IR blasters.
    if len(cleaned) > max_pulses:
        gap_indices = [i for i in range(1, len(cleaned), 2) if cleaned[i] >= 4500]
        if len(gap_indices) >= 2:
            cut = gap_indices[1] + 1
            if cut > max_pulses:
                cut = gap_indices[0] + 1
            if 12 <= cut <= max_pulses:
                cleaned = cleaned[:cut]
        if len(cleaned) > max_pulses:
            cleaned = cleaned[:max_pulses]

    # Convert to alternating +pulse / -space microseconds required by HA infrared.
    return [val if idx % 2 == 0 else -val for idx, val in enumerate(cleaned)]


def decode_broadlink_b64_to_timings(b64_code: str) -> list[int] | None:
    """Decode a Broadlink Base64 IR packet (used by SmartIR) into signed microsecond timings."""
    try:
        raw = base64.b64decode(b64_code.strip())
    except Exception:  # noqa: BLE001
        return None
    if len(raw) < 6 or raw[0] != 0x26:
        return None
    length = raw[2] | (raw[3] << 8)
    payload = raw[4 : 4 + length]
    if not payload:
        return None

    tick_us = 1_000_000.0 / 32768.0
    unsigned: list[int] = []
    i = 0
    while i < len(payload):
        b = payload[i]
        if b == 0x0D and i + 1 < len(payload) and payload[i + 1] == 0x05:
            break
        if b == 0x00:
            if i + 2 >= len(payload):
                break
            ticks = (payload[i + 1] << 8) | payload[i + 2]
            i += 3
        else:
            ticks = b
            i += 1
        us = int(round(ticks * tick_us))
        if us > 0:
            unsigned.append(us)
    if len(unsigned) < 6:
        return None
    return trim_raw_timings(unsigned)


def _encode_nec_fallback(addr_bytes: list[int], cmd_bytes: list[int], extended: bool = False) -> list[int]:
    """Pure-Python NEC / NECext 38kHz encoder (LSB-first)."""
    b0 = addr_bytes[0] & 0xFF
    b1 = (addr_bytes[1] & 0xFF) if extended else ((~b0) & 0xFF)
    c0 = cmd_bytes[0] & 0xFF
    c1 = (cmd_bytes[1] & 0xFF) if (len(cmd_bytes) > 1 and cmd_bytes[1] != 0 and extended) else ((~c0) & 0xFF)
    timings = [9000, -4500]
    for byte in (b0, b1, c0, c1):
        for bit in range(8):
            timings.append(562)
            timings.append(-1687 if (byte >> bit) & 1 else -562)
    timings.append(562)
    return timings


def _encode_samsung32_fallback(addr_bytes: list[int], cmd_bytes: list[int]) -> list[int]:
    """Pure-Python Samsung32 38kHz encoder."""
    b0 = addr_bytes[0] & 0xFF
    c0 = cmd_bytes[0] & 0xFF
    timings = [4500, -4500]
    for byte in (b0, b0, c0, (~c0) & 0xFF):
        for bit in range(8):
            timings.append(560)
            timings.append(-1690 if (byte >> bit) & 1 else -560)
    timings.append(560)
    return timings


def encode_flipper_parsed(
    protocol: str, address_hex: str, command_hex: str
) -> tuple[list[int], int] | None:
    """Encode a Flipper `type: parsed` IR entry into (signed_timings_us, modulation_hz)."""
    try:
        addr_bytes = [int(x, 16) for x in address_hex.strip().split()]
        cmd_bytes = [int(x, 16) for x in command_hex.strip().split()]
    except ValueError:
        return None
    if not addr_bytes or not cmd_bytes:
        return None
    while len(addr_bytes) < 4:
        addr_bytes.append(0)
    while len(cmd_bytes) < 4:
        cmd_bytes.append(0)

    proto = protocol.strip().lower()

    # Try HA 2026.x built-in infrared_protocols first when available.
    try:
        if proto == "nec":
            from infrared_protocols.commands.nec import NECCommand

            cmd = NECCommand(address=addr_bytes[0], command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
        if proto == "necext":
            from infrared_protocols.commands.nec import NECCommand

            addr16 = addr_bytes[0] | (addr_bytes[1] << 8)
            cmd = NECCommand(address=addr16, command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
        if proto == "samsung32":
            from infrared_protocols.commands.samsung import Samsung32Command

            cmd = Samsung32Command(address=addr_bytes[0], command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
        if proto in ("sirc", "sirc15", "sirc20"):
            from infrared_protocols.commands.sony import SonyCommand

            bits = 5 if proto == "sirc" else (8 if proto == "sirc15" else 13)
            addr_val = addr_bytes[0] | (addr_bytes[1] << 8)
            cmd = SonyCommand(address=addr_val, address_bits=bits, command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
        if proto in ("rc5", "rc5x"):
            from infrared_protocols.commands.rc5 import RC5Command

            cmd = RC5Command(address=addr_bytes[0], command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
        if proto == "rc6":
            from infrared_protocols.commands.rc6 import RC6Command

            cmd = RC6Command(address=addr_bytes[0], command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
        if proto == "pioneer":
            from infrared_protocols.commands.pioneer import PioneerCommand

            cmd = PioneerCommand(address=addr_bytes[0], command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
        if proto == "sharp":
            from infrared_protocols.commands.sharp import SharpCommand

            cmd = SharpCommand(address=addr_bytes[0], command=cmd_bytes[0])
            return [int(x) for x in cmd.get_raw_timings()], cmd.modulation
    except Exception:  # noqa: BLE001
        pass

    # Pure-Python fallback encoders for NEC / NECext / Samsung32.
    if proto in ("nec", "nec42"):
        return _encode_nec_fallback(addr_bytes, cmd_bytes, extended=False), 38000
    if proto in ("necext", "nec42ext"):
        return _encode_nec_fallback(addr_bytes, cmd_bytes, extended=True), 38000
    if proto == "samsung32":
        return _encode_samsung32_fallback(addr_bytes, cmd_bytes), 38000
    return None


def parse_flipper_ir_text(text: str) -> list[dict[str, Any]]:
    """Parse a Flipper Zero `.ir` file into a list of normalized buttons with signals."""
    blocks: list[dict[str, str]] = []
    cur: dict[str, str] = {}
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith("#"):
            if cur.get("name"):
                blocks.append(cur)
                cur = {}
            continue
        if ":" not in line:
            continue
        key, val = line.split(":", 1)
        key = key.strip().lower()
        val = val.strip()
        if key in ("filetype", "version"):
            continue
        if key == "name" and cur.get("name"):
            blocks.append(cur)
            cur = {}
        cur[key] = val
    if cur.get("name"):
        blocks.append(cur)

    buttons: list[dict[str, Any]] = []
    seen_names: set[str] = set()
    for block in blocks:
        name = block.get("name", "").strip()
        if not name or name.lower() in seen_names:
            continue
        sig_type = block.get("type", "").lower()
        signal: dict[str, Any] | None = None
        protocol_label = sig_type

        if sig_type == "raw":
            raw_str = block.get("data", "")
            vals = []
            for tok in raw_str.split():
                try:
                    vals.append(int(tok))
                except ValueError:
                    pass
            timings = trim_raw_timings(vals)
            if len(timings) >= 6:
                try:
                    freq = int(float(block.get("frequency", DEFAULT_MODULATION_HZ)))
                except ValueError:
                    freq = DEFAULT_MODULATION_HZ
                if not (10000 <= freq <= 100000):
                    freq = DEFAULT_MODULATION_HZ
                signal = {
                    "format": "raw_timings",
                    "timings": timings,
                    "modulation": freq,
                }
                protocol_label = f"Raw {round(freq / 1000)}kHz"
        elif sig_type == "parsed":
            proto = block.get("protocol", "")
            addr = block.get("address", "")
            cmd = block.get("command", "")
            encoded = encode_flipper_parsed(proto, addr, cmd)
            if encoded:
                timings, mod = encoded
                signal = {
                    "format": "raw_timings",
                    "timings": timings,
                    "modulation": mod,
                }
                protocol_label = proto or "Parsed"

        if signal is None:
            continue

        seen_names.add(name.lower())
        label = prettify_label(name)
        buttons.append(
            {
                "name": name,
                "label": label,
                "icon": guess_button_icon(label),
                "protocol": protocol_label,
                "signal": signal,
            }
        )
    return buttons


def _flatten_smartir_commands(
    node: Any, prefix: str, out: list[tuple[str, str]], limit: int = 36
) -> None:
    if len(out) >= limit:
        return
    if isinstance(node, str) and len(node.strip()) >= 8:
        out.append((prefix or "Command", node.strip()))
    elif isinstance(node, dict):
        for k, v in node.items():
            if len(out) >= limit:
                break
            next_prefix = f"{prefix} {k}".strip() if prefix else str(k)
            _flatten_smartir_commands(v, next_prefix, out, limit)


def parse_smartir_json(text: str) -> tuple[str, str, list[dict[str, Any]]] | None:
    """Parse a SmartIR JSON file into (brand, model, buttons)."""
    try:
        data = json.loads(text)
    except Exception:  # noqa: BLE001
        return None
    if not isinstance(data, dict) or not isinstance(data.get("commands"), dict):
        return None

    brand = str(data.get("manufacturer") or "Unknown").strip()
    models = data.get("supportedModels")
    if isinstance(models, list) and models:
        model = ", ".join(str(m).strip() for m in models[:3] if str(m).strip())
    else:
        model = "SmartIR Profile"
    controller = str(data.get("supportedController") or "").lower()

    flat: list[tuple[str, str]] = []
    _flatten_smartir_commands(data["commands"], "", flat, limit=32)

    buttons: list[dict[str, Any]] = []
    for raw_name, code in flat:
        signal: dict[str, Any] = {"modulation": DEFAULT_MODULATION_HZ}
        if controller == "broadlink" or code.startswith(("Jg", "sg", "JgB")):
            timings = decode_broadlink_b64_to_timings(code)
            if timings:
                signal["timings"] = timings
                signal["format"] = "raw_timings"
            else:
                signal["code"] = f"b64:{code}"
                signal["format"] = "remote_command"
        else:
            signal["code"] = code
            signal["format"] = "tuya_b64"

        label = prettify_label(raw_name)
        buttons.append(
            {
                "name": raw_name,
                "label": label,
                "icon": guess_button_icon(label),
                "protocol": f"SmartIR ({data.get('supportedController') or 'IR'})",
                "signal": signal,
            }
        )

    if not buttons:
        return None
    return brand, model, buttons


def _init_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS sources (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                repo TEXT NOT NULL,
                branch TEXT NOT NULL,
                commit_sha TEXT,
                device_count INTEGER DEFAULT 0,
                button_count INTEGER DEFAULT 0,
                last_checked TEXT,
                last_updated TEXT,
                status TEXT DEFAULT 'not_installed',
                error TEXT DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS devices (
                id TEXT PRIMARY KEY,
                source TEXT NOT NULL,
                category TEXT NOT NULL,
                device_type TEXT NOT NULL,
                brand TEXT NOT NULL,
                model TEXT NOT NULL,
                file_path TEXT NOT NULL,
                button_count INTEGER DEFAULT 0,
                search_text TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS buttons (
                device_id TEXT NOT NULL,
                seq INTEGER NOT NULL,
                name TEXT NOT NULL,
                label TEXT NOT NULL,
                icon TEXT NOT NULL,
                protocol TEXT NOT NULL,
                signal_json TEXT NOT NULL,
                PRIMARY KEY (device_id, seq)
            );
            CREATE INDEX IF NOT EXISTS idx_devices_type ON devices(device_type);
            CREATE INDEX IF NOT EXISTS idx_devices_brand ON devices(brand);
            CREATE INDEX IF NOT EXISTS idx_devices_source ON devices(source);
            CREATE INDEX IF NOT EXISTS idx_devices_search ON devices(search_text);
            """
        )


def _fetch_latest_commit(repo: str, branch: str) -> str | None:
    url = f"https://api.github.com/repos/{repo}/commits/{branch}"
    req = Request(url, headers={"User-Agent": "rf-dashboard-ha/1.2", "Accept": "application/vnd.github.v3+json"})
    try:
        with urlopen(req, timeout=20) as resp:  # noqa: S310
            payload = json.loads(resp.read().decode("utf-8"))
            sha = str(payload.get("sha") or "")
            return sha[:12] if sha else None
    except Exception as err:  # noqa: BLE001
        _LOGGER.debug("Could not check latest commit for %s: %s", repo, err)
        return None


def _download_tarball(repo: str, branch: str) -> bytes:
    url = f"https://codeload.github.com/{repo}/tar.gz/refs/heads/{branch}"
    req = Request(url, headers={"User-Agent": "rf-dashboard-ha/1.2"})
    with urlopen(req, timeout=180) as resp:  # noqa: S310
        return resp.read()


def _sync_source_blocking(db_path: Path, src: dict[str, str], force: bool = False) -> dict[str, Any]:
    """Download and index a single GitHub IR repository into SQLite (runs in executor)."""
    _init_db(db_path)
    src_id = src["id"]
    repo = src["repo"]
    branch = src["branch"]
    now = _utc_now()

    with sqlite3.connect(db_path) as conn:
        row = conn.execute(
            "SELECT commit_sha, device_count, button_count, last_updated FROM sources WHERE id = ?",
            (src_id,),
        ).fetchone()
    prev_sha = row[0] if row else None
    prev_devices = row[1] if row else 0

    latest_sha = _fetch_latest_commit(repo, branch)
    if not force and prev_sha and latest_sha and prev_sha == latest_sha and prev_devices > 0:
        with sqlite3.connect(db_path) as conn:
            conn.execute(
                "UPDATE sources SET last_checked = ?, status = 'up_to_date', error = '' WHERE id = ?",
                (now, src_id),
            )
        return {"id": src_id, "updated": False, "commit_sha": prev_sha, "device_count": prev_devices}

    tar_bytes = _download_tarball(repo, branch)
    device_rows: list[tuple[Any, ...]] = []
    button_rows: list[tuple[Any, ...]] = []

    with tarfile.open(fileobj=io.BytesIO(tar_bytes), mode="r:gz") as tf:
        for member in tf.getmembers():
            if not member.isfile():
                continue
            # Strip top-level tarball prefix (e.g. Flipper-IRDB-main/...)
            parts = member.name.split("/", 1)
            if len(parts) < 2:
                continue
            rel_path = parts[1]

            if src_id == "flipper_irdb":
                if not rel_path.lower().endswith(".ir") or rel_path.startswith("."):
                    continue
                segs = rel_path.split("/")
                if len(segs) < 3:
                    continue
                category = segs[0]
                brand = segs[1].replace("_", " ").strip()
                model = Path(segs[-1]).stem.replace("_", " ").strip()
                if brand.lower() in model.lower() and model.lower().startswith(brand.lower()):
                    trimmed = model[len(brand) :].strip(" -_")
                    if trimmed:
                        model = trimmed
                dtype = CATEGORY_TO_DEVICE_TYPE.get(category.lower(), "custom")

                f = tf.extractfile(member)
                if f is None:
                    continue
                try:
                    content = f.read().decode("utf-8", errors="ignore")
                except Exception:  # noqa: BLE001
                    continue
                parsed_btns = parse_flipper_ir_text(content)
                if not parsed_btns:
                    continue

                dev_id = f"{src_id}:{rel_path}"
                search = f"{brand} {model} {category.replace('_', ' ')} {dtype}".lower()
                device_rows.append(
                    (dev_id, src_id, category, dtype, brand, model, rel_path, len(parsed_btns), search)
                )
                for seq, b in enumerate(parsed_btns):
                    button_rows.append(
                        (
                            dev_id,
                            seq,
                            b["name"],
                            b["label"],
                            b["icon"],
                            b["protocol"],
                            json.dumps(b["signal"], separators=(",", ":")),
                        )
                    )

            elif src_id == "smartir":
                if not rel_path.startswith("codes/") or not rel_path.endswith(".json"):
                    continue
                segs = rel_path.split("/")
                if len(segs) < 3:
                    continue
                category = segs[1]
                dtype = CATEGORY_TO_DEVICE_TYPE.get(category.lower(), "custom")
                f = tf.extractfile(member)
                if f is None:
                    continue
                try:
                    content = f.read().decode("utf-8", errors="ignore")
                except Exception:  # noqa: BLE001
                    continue
                parsed = parse_smartir_json(content)
                if parsed is None:
                    continue
                brand, model, parsed_btns = parsed
                code_num = Path(segs[-1]).stem
                model_label = f"{model} (#{code_num})" if model else f"Profile #{code_num}"
                dev_id = f"{src_id}:{rel_path}"
                search = f"{brand} {model_label} {category} {dtype}".lower()
                device_rows.append(
                    (dev_id, src_id, category, dtype, brand, model_label, rel_path, len(parsed_btns), search)
                )
                for seq, b in enumerate(parsed_btns):
                    button_rows.append(
                        (
                            dev_id,
                            seq,
                            b["name"],
                            b["label"],
                            b["icon"],
                            b["protocol"],
                            json.dumps(b["signal"], separators=(",", ":")),
                        )
                    )

    with sqlite3.connect(db_path) as conn:
        conn.execute("DELETE FROM buttons WHERE device_id IN (SELECT id FROM devices WHERE source = ?)", (src_id,))
        conn.execute("DELETE FROM devices WHERE source = ?", (src_id,))
        conn.executemany(
            "INSERT OR REPLACE INTO devices VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            device_rows,
        )
        conn.executemany(
            "INSERT OR REPLACE INTO buttons VALUES (?, ?, ?, ?, ?, ?, ?)",
            button_rows,
        )
        conn.execute(
            """
            INSERT OR REPLACE INTO sources
                (id, name, repo, branch, commit_sha, device_count, button_count, last_checked, last_updated, status, error)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', '')
            """,
            (
                src_id,
                src["name"],
                repo,
                branch,
                latest_sha or "synced",
                len(device_rows),
                len(button_rows),
                now,
                now,
            ),
        )

    return {
        "id": src_id,
        "updated": True,
        "commit_sha": latest_sha or "synced",
        "device_count": len(device_rows),
        "button_count": len(button_rows),
    }


class IrCodeLibrary:
    """Manages local SQLite IR library storage, sync, custom uploads, and faceted search."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        self._db_path = Path(hass.config.path(LIBRARY_DIR_NAME, LIBRARY_DB_FILE))
        self._settings_store: Store[dict[str, Any]] = Store(
            hass, LIBRARY_SETTINGS_VERSION, LIBRARY_SETTINGS_KEY
        )
        self._settings: dict[str, Any] = {"auto_update": "weekly"}
        self._sync_lock = asyncio.Lock()
        self._syncing = False
        self._sync_stage = ""

    @property
    def auto_update(self) -> str:
        return str(self._settings.get("auto_update", "weekly"))

    async def async_setup(self) -> None:
        """Initialize settings store and ensure SQLite schema exists."""
        loaded = await self._settings_store.async_load()
        if isinstance(loaded, dict) and loaded.get("auto_update") in ("daily", "weekly", "manual"):
            self._settings = {"auto_update": loaded["auto_update"]}
        await self._hass.async_add_executor_job(_init_db, self._db_path)

    async def async_set_settings(self, auto_update: str) -> dict[str, Any]:
        if auto_update not in ("daily", "weekly", "manual"):
            raise HomeAssistantError("Auto-update must be daily, weekly, or manual.")
        self._settings["auto_update"] = auto_update
        await self._settings_store.async_save(self._settings)
        return dict(self._settings)

    def _query_status_blocking(self) -> dict[str, Any]:
        _init_db(self._db_path)
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM sources").fetchall()}
            total_devices = conn.execute("SELECT COUNT(*) FROM devices").fetchone()[0]
            total_buttons = conn.execute("SELECT COUNT(*) FROM buttons").fetchone()[0]
            custom_rows = conn.execute(
                "SELECT id, device_type, brand, model, button_count FROM devices WHERE source = 'custom' ORDER BY brand, model"
            ).fetchall()

        sources = []
        for cfg in SOURCES_CONFIG:
            row = rows.get(cfg["id"], {})
            sources.append(
                {
                    "id": cfg["id"],
                    "name": cfg["name"],
                    "repo": cfg["repo"],
                    "description": cfg["description"],
                    "commit_sha": row.get("commit_sha") or "",
                    "device_count": int(row.get("device_count") or 0),
                    "button_count": int(row.get("button_count") or 0),
                    "last_checked": row.get("last_checked") or "",
                    "last_updated": row.get("last_updated") or "",
                    "status": row.get("status") or "not_installed",
                    "error": row.get("error") or "",
                }
            )

        return {
            "installed": total_devices > 0,
            "total_devices": total_devices,
            "total_buttons": total_buttons,
            "syncing": self._syncing,
            "sync_stage": self._sync_stage,
            "auto_update": self.auto_update,
            "sources": sources,
            "custom_devices": [dict(r) for r in custom_rows],
        }

    async def async_get_status(self) -> dict[str, Any]:
        return await self._hass.async_add_executor_job(self._query_status_blocking)

    async def async_sync(self, force: bool = False, source_id: str | None = None) -> dict[str, Any]:
        """Check and sync upstream IR code repositories."""
        if self._sync_lock.locked():
            raise HomeAssistantError("IR code library sync is already running.")

        async with self._sync_lock:
            self._syncing = True
            results: list[dict[str, Any]] = []
            try:
                targets = (
                    [s for s in SOURCES_CONFIG if s["id"] == source_id]
                    if source_id
                    else list(SOURCES_CONFIG)
                )
                for src in targets:
                    self._sync_stage = f"Syncing {src['name']}…"
                    try:
                        res = await self._hass.async_add_executor_job(
                            _sync_source_blocking, self._db_path, src, force
                        )
                        results.append(res)
                    except Exception as err:  # noqa: BLE001
                        _LOGGER.warning("Failed to sync %s: %s", src["name"], err)
                        now = _utc_now()
                        await self._hass.async_add_executor_job(
                            self._record_source_error, src, now, str(err)
                        )
                        results.append({"id": src["id"], "updated": False, "error": str(err)})
            finally:
                self._syncing = False
                self._sync_stage = ""
                self._hass.bus.async_fire(EVENT_LIBRARY_UPDATED)

        status = await self.async_get_status()
        status["sync_results"] = results
        return status

    def _record_source_error(self, src: dict[str, str], now: str, message: str) -> None:
        _init_db(self._db_path)
        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                """
                INSERT INTO sources (id, name, repo, branch, last_checked, status, error)
                VALUES (?, ?, ?, ?, ?, 'error', ?)
                ON CONFLICT(id) DO UPDATE SET last_checked=excluded.last_checked, status='error', error=excluded.error
                """,
                (src["id"], src["name"], src["repo"], src["branch"], now, message[:240]),
            )

    def _browse_blocking(
        self,
        device_type: str | None = None,
        brand: str | None = None,
        query: str | None = None,
        source: str | None = None,
        limit: int = 40,
        offset: int = 0,
    ) -> dict[str, Any]:
        _init_db(self._db_path)
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row

            # 1. Compute device_type facet counts (respecting source + query)
            base_clauses: list[str] = []
            base_params: list[Any] = []
            if source and source != "all":
                base_clauses.append("source = ?")
                base_params.append(source)
            q_tokens = [t for t in re.split(r"\s+", (query or "").strip().lower()) if t]
            for tok in q_tokens:
                base_clauses.append("search_text LIKE ?")
                base_params.append(f"%{tok}%")

            base_where = f"WHERE {' AND '.join(base_clauses)}" if base_clauses else ""
            dt_rows = conn.execute(
                f"SELECT device_type AS id, COUNT(*) AS count FROM devices {base_where} GROUP BY device_type ORDER BY count DESC",
                base_params,
            ).fetchall()

            # 2. Compute brand facet counts (respecting source + query + device_type)
            brand_clauses = list(base_clauses)
            brand_params = list(base_params)
            if device_type and device_type != "all":
                brand_clauses.append("device_type = ?")
                brand_params.append(device_type)
            brand_where = f"WHERE {' AND '.join(brand_clauses)}" if brand_clauses else ""
            brand_rows = conn.execute(
                f"SELECT brand, COUNT(*) AS count FROM devices {brand_where} GROUP BY brand ORDER BY count DESC, brand ASC LIMIT 40",
                brand_params,
            ).fetchall()

            # 3. Fetch matching device rows
            item_clauses = list(brand_clauses)
            item_params = list(brand_params)
            if brand and brand != "all":
                item_clauses.append("LOWER(brand) = LOWER(?)")
                item_params.append(brand)
            item_where = f"WHERE {' AND '.join(item_clauses)}" if item_clauses else ""

            total = conn.execute(
                f"SELECT COUNT(*) FROM devices {item_where}", item_params
            ).fetchone()[0]

            rows = conn.execute(
                f"""
                SELECT id, source, category, device_type, brand, model, button_count
                FROM devices {item_where}
                ORDER BY
                    CASE WHEN source = 'custom' THEN 0 ELSE 1 END,
                    brand COLLATE NOCASE ASC,
                    model COLLATE NOCASE ASC
                LIMIT ? OFFSET ?
                """,
                [*item_params, max(1, min(100, int(limit))), max(0, int(offset))],
            ).fetchall()

        return {
            "total": total,
            "device_types": [dict(r) for r in dt_rows],
            "brands": [dict(r) for r in brand_rows],
            "items": [dict(r) for r in rows],
        }

    async def async_browse(
        self,
        device_type: str | None = None,
        brand: str | None = None,
        query: str | None = None,
        source: str | None = None,
        limit: int = 40,
        offset: int = 0,
    ) -> dict[str, Any]:
        return await self._hass.async_add_executor_job(
            self._browse_blocking, device_type, brand, query, source, limit, offset
        )

    def _get_device_blocking(self, device_id: str) -> dict[str, Any] | None:
        _init_db(self._db_path)
        with sqlite3.connect(self._db_path) as conn:
            conn.row_factory = sqlite3.Row
            dev = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
            if dev is None:
                return None
            btn_rows = conn.execute(
                "SELECT seq, name, label, icon, protocol, signal_json FROM buttons WHERE device_id = ? ORDER BY seq ASC",
                (device_id,),
            ).fetchall()
        buttons = []
        for b in btn_rows:
            try:
                sig = json.loads(b["signal_json"])
            except Exception:  # noqa: BLE001
                continue
            buttons.append(
                {
                    "id": re.sub(r"[^a-z0-9]+", "_", b["name"].lower()).strip("_") or f"btn_{b['seq']}",
                    "name": b["name"],
                    "label": b["label"],
                    "icon": b["icon"],
                    "protocol": b["protocol"],
                    "signal": sig,
                }
            )
        return {**dict(dev), "buttons": buttons}

    async def async_get_device(self, device_id: str) -> dict[str, Any]:
        dev = await self._hass.async_add_executor_job(self._get_device_blocking, device_id)
        if dev is None:
            raise HomeAssistantError(f"Library device '{device_id}' was not found.")
        return dev

    def _upload_custom_blocking(
        self,
        brand: str,
        model: str,
        device_type: str,
        filename: str,
        content: str,
    ) -> dict[str, Any]:
        _init_db(self._db_path)
        parsed_btns: list[dict[str, Any]] = []
        brand_clean = brand.strip()
        model_clean = model.strip()

        lower_name = (filename or "").lower()
        stripped = content.strip()
        if lower_name.endswith(".json") or stripped.startswith("{"):
            smart = parse_smartir_json(stripped)
            if smart:
                s_brand, s_model, parsed_btns = smart
                if not brand_clean:
                    brand_clean = s_brand
                if not model_clean:
                    model_clean = s_model
            else:
                # Also accept RF Dashboard exported remote JSON
                try:
                    rem = json.loads(stripped)
                    if isinstance(rem, dict) and isinstance(rem.get("buttons"), list):
                        for b in rem["buttons"]:
                            if isinstance(b, dict) and b.get("signal"):
                                lbl = prettify_label(b.get("label") or b.get("id") or "Button")
                                parsed_btns.append(
                                    {
                                        "name": b.get("id") or lbl,
                                        "label": lbl,
                                        "icon": b.get("icon") or guess_button_icon(lbl),
                                        "protocol": b["signal"].get("format") or "Custom",
                                        "signal": b["signal"],
                                    }
                                )
                        if not model_clean and rem.get("name"):
                            model_clean = str(rem["name"]).strip()
                except Exception:  # noqa: BLE001
                    pass
        else:
            parsed_btns = parse_flipper_ir_text(content)

        if not parsed_btns:
            raise ValueError(
                "No valid IR signals found. Upload a Flipper .ir file, SmartIR .json file, or RF Dashboard JSON."
            )

        brand_clean = brand_clean or "Custom"
        model_clean = model_clean or (Path(filename).stem if filename else "Uploaded Remote")
        slug = re.sub(r"[^a-z0-9]+", "_", f"{brand_clean}_{model_clean}".lower()).strip("_")[:64]
        dev_id = f"custom:{slug}_{int(datetime.now(timezone.utc).timestamp())}"
        search = f"{brand_clean} {model_clean} custom {device_type}".lower()

        with sqlite3.connect(self._db_path) as conn:
            conn.execute(
                "INSERT OR REPLACE INTO devices VALUES (?, 'custom', 'Custom', ?, ?, ?, ?, ?, ?)",
                (dev_id, device_type or "custom", brand_clean, model_clean, filename or "upload.ir", len(parsed_btns), search),
            )
            conn.executemany(
                "INSERT OR REPLACE INTO buttons VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    (
                        dev_id,
                        seq,
                        b["name"],
                        b["label"],
                        b["icon"],
                        b["protocol"],
                        json.dumps(b["signal"], separators=(",", ":")),
                    )
                    for seq, b in enumerate(parsed_btns)
                ],
            )
        return {
            "id": dev_id,
            "brand": brand_clean,
            "model": model_clean,
            "device_type": device_type or "custom",
            "button_count": len(parsed_btns),
        }

    async def async_upload_custom(
        self,
        brand: str,
        model: str,
        device_type: str,
        filename: str,
        content: str,
    ) -> dict[str, Any]:
        try:
            res = await self._hass.async_add_executor_job(
                self._upload_custom_blocking, brand, model, device_type, filename, content
            )
        except ValueError as err:
            raise HomeAssistantError(str(err)) from err
        self._hass.bus.async_fire(EVENT_LIBRARY_UPDATED)
        return res

    def _delete_custom_blocking(self, device_id: str) -> bool:
        if not device_id.startswith("custom:"):
            return False
        _init_db(self._db_path)
        with sqlite3.connect(self._db_path) as conn:
            conn.execute("DELETE FROM buttons WHERE device_id = ?", (device_id,))
            cur = conn.execute("DELETE FROM devices WHERE id = ? AND source = 'custom'", (device_id,))
            return cur.rowcount > 0

    async def async_delete_custom(self, device_id: str) -> bool:
        deleted = await self._hass.async_add_executor_job(self._delete_custom_blocking, device_id)
        if deleted:
            self._hass.bus.async_fire(EVENT_LIBRARY_UPDATED)
        return deleted
