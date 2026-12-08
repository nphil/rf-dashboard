"""Constants, device types, and starter remote presets for RF Dashboard."""

from __future__ import annotations

from typing import Any

DOMAIN = "rf_dashboard"
STORAGE_KEY = "rf_dashboard.ir_remotes"
STORAGE_VERSION = 1

ASSET_BASE = "/rf_dashboard"
CARD_RESOURCES: tuple[str, ...] = (
    f"{ASSET_BASE}/ir-remote-card.js",
    f"{ASSET_BASE}/ir-dashboard-card.js",
)

EVENT_REMOTES_UPDATED = f"{DOMAIN}_ir_remotes_updated"

DEFAULT_LEARN_TIMEOUT = 30
DEFAULT_MODULATION_HZ = 38000
DEFAULT_REPEAT_DELAY_MS = 150
MAX_REPEATS = 10
MAX_IMAGE_DATA_URL_LEN = 260_000

ACCENT_SWATCHES: list[dict[str, str]] = [
    {"id": "ember", "label": "Ember", "color": "#E87B35"},
    {"id": "sky", "label": "Sky", "color": "#38BDF8"},
    {"id": "teal", "label": "Teal", "color": "#3FA7A0"},
    {"id": "amber", "label": "Amber", "color": "#F2B84B"},
    {"id": "violet", "label": "Violet", "color": "#8B7CF6"},
    {"id": "sage", "label": "Sage", "color": "#5DA271"},
    {"id": "indigo", "label": "Indigo", "color": "#6366F1"},
    {"id": "slate", "label": "Slate", "color": "#7C8A99"},
]

DEVICE_TYPES: list[dict[str, Any]] = [
    {"id": "oil_heater", "name": "Oil / Space Heater", "group": "Climate & air", "icon": "mdi:radiator", "accent": "#E87B35", "default_columns": 2, "default_chassis": "handset", "hint": "Radiator or convection heater"},
    {"id": "ac", "name": "Air Conditioner / Mini-Split", "group": "Climate & air", "icon": "mdi:air-conditioner", "accent": "#38BDF8", "default_columns": 2, "default_chassis": "handset", "hint": "Wall split, window, or portable AC"},
    {"id": "tower_fan", "name": "Tower / Standing Fan", "group": "Climate & air", "icon": "mdi:fan", "accent": "#22D3EE", "default_columns": 2, "default_chassis": "handset", "hint": "Oscillating tower or pedestal fan"},
    {"id": "ceiling_fan", "name": "Ceiling Fan", "group": "Climate & air", "icon": "mdi:ceiling-fan", "accent": "#38BDF8", "default_columns": 2, "default_chassis": "compact", "hint": "Overhead fan and light kit"},
    {"id": "air_purifier", "name": "Air Purifier", "group": "Climate & air", "icon": "mdi:air-purifier", "accent": "#5DA271", "default_columns": 2, "default_chassis": "handset", "hint": "HEPA room purifier"},
    {"id": "bladeless_purifier", "name": "Bladeless Purifier / Hot+Cool", "group": "Climate & air", "icon": "mdi:air-filter", "accent": "#38BDF8", "default_columns": 2, "default_chassis": "curved", "hint": "Dyson Pure Hot+Cool or bladeless fan"},
    {"id": "humidifier", "name": "Humidifier / Dehumidifier", "group": "Climate & air", "icon": "mdi:air-humidifier", "accent": "#38BDF8", "default_columns": 2, "default_chassis": "compact", "hint": "Mist humidifier or dehumidifier"},
    {"id": "fireplace", "name": "Electric Fireplace", "group": "Climate & air", "icon": "mdi:fireplace", "accent": "#F59E0B", "default_columns": 2, "default_chassis": "compact", "hint": "Flame brightness and heat control"},
    {"id": "tv", "name": "Television", "group": "Entertainment", "icon": "mdi:television", "accent": "#3FA7A0", "default_columns": 3, "default_chassis": "handset", "hint": "Power, input, volume, and channels"},
    {"id": "projector", "name": "Projector", "group": "Entertainment", "icon": "mdi:projector", "accent": "#6366F1", "default_columns": 3, "default_chassis": "compact", "hint": "Home theater or ceiling projector"},
    {"id": "soundbar", "name": "Soundbar", "group": "Entertainment", "icon": "mdi:soundbar", "accent": "#8B7CF6", "default_columns": 3, "default_chassis": "compact", "hint": "Audio bar, volume, source, and EQ"},
    {"id": "avr", "name": "AV Receiver / Amplifier", "group": "Entertainment", "icon": "mdi:audio-video", "accent": "#8B7CF6", "default_columns": 3, "default_chassis": "grid", "hint": "Multi-input stereo or surround amp"},
    {"id": "media_box", "name": "Streaming / Media Box", "group": "Entertainment", "icon": "mdi:set-top-box", "accent": "#3FA7A0", "default_columns": 3, "default_chassis": "handset", "hint": "Cable box, Blu-ray, or media player"},
    {"id": "led_strip", "name": "LED Strip / Light Bar", "group": "Lighting", "icon": "mdi:led-strip-variant", "accent": "#F2B84B", "default_columns": 2, "default_chassis": "compact", "hint": "Color, brightness, and scene bar"},
    {"id": "lamp", "name": "Floor / Desk Lamp", "group": "Lighting", "icon": "mdi:floor-lamp", "accent": "#F2B84B", "default_columns": 2, "default_chassis": "compact", "hint": "Dimming and color temperature lamp"},
    {"id": "candles", "name": "Accent Lights / Candles", "group": "Lighting", "icon": "mdi:candle", "accent": "#F59E0B", "default_columns": 2, "default_chassis": "compact", "hint": "Flameless candles and timer lights"},
    {"id": "blinds", "name": "Motorized Blinds / Shades", "group": "Home & utility", "icon": "mdi:blinds", "accent": "#5DA271", "default_columns": 3, "default_chassis": "compact", "hint": "Open, stop, close, and presets"},
    {"id": "vacuum", "name": "Robot Vacuum", "group": "Home & utility", "icon": "mdi:robot-vacuum", "accent": "#3FA7A0", "default_columns": 3, "default_chassis": "compact", "hint": "Clean, spot, dock, and suction"},
    {"id": "custom", "name": "Custom / Other Device", "group": "Home & utility", "icon": "mdi:remote", "accent": "#7C8A99", "default_columns": 2, "default_chassis": "handset", "hint": "Start with a clean custom layout"},
]

BUILT_IN_PRESETS: list[dict[str, Any]] = [
    {
        "id": "oil_heater",
        "name": "Oil / Space Heater",
        "description": "7-button heater handset (Power, +, Mode, -, Timer, Display, Mute)",
        "device_type": "oil_heater",
        "category": "heater",
        "icon": "mdi:radiator",
        "accent": "#E87B35",
        "chassis": "handset",
        "columns": 2,
        "buttons": [
            {"id": "power", "label": "Power", "sublabel": "On / Off", "icon": "mdi:power", "span": 2, "tone": "accent", "kind": "button", "repeats": 1},
            {"id": "level_up", "label": "Increase", "sublabel": "Level / Temp +", "icon": "mdi:plus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mode", "label": "Mode", "sublabel": "Heat / ECO", "icon": "mdi:heat-wave", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "level_down", "label": "Decrease", "sublabel": "Level / Temp -", "icon": "mdi:minus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "timer", "label": "Timer", "sublabel": "Auto off", "icon": "mdi:clock-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "display", "label": "Display", "sublabel": "Lights on/off", "icon": "mdi:lightbulb-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mute", "label": "Mute", "sublabel": "Sound on/off", "icon": "mdi:volume-off", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
        ],
    },
    {
        "id": "fan",
        "name": "Tower / Room Fan",
        "description": "Power, speed +/-, oscillation, mode, timer, and mute",
        "device_type": "tower_fan",
        "category": "fan",
        "icon": "mdi:fan",
        "accent": "#22D3EE",
        "chassis": "handset",
        "columns": 2,
        "buttons": [
            {"id": "power", "label": "Power", "sublabel": "On / Off", "icon": "mdi:power", "span": 2, "tone": "accent", "kind": "button", "repeats": 1},
            {"id": "speed_up", "label": "Speed +", "sublabel": "Faster", "icon": "mdi:fan-plus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "oscillate", "label": "Oscillate", "sublabel": "Sweep", "icon": "mdi:arrow-left-right", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "speed_down", "label": "Speed -", "sublabel": "Slower", "icon": "mdi:fan-minus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mode", "label": "Mode", "sublabel": "Breeze / Sleep", "icon": "mdi:weather-windy", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "timer", "label": "Timer", "sublabel": "Schedule", "icon": "mdi:clock-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mute", "label": "Mute", "sublabel": "Beeps", "icon": "mdi:volume-off", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
        ],
    },
    {
        "id": "ac_climate",
        "name": "Air Conditioner",
        "description": "Power, temperature +/-, mode, fan speed, swing, and timer",
        "device_type": "ac",
        "category": "climate",
        "icon": "mdi:air-conditioner",
        "accent": "#38BDF8",
        "chassis": "handset",
        "columns": 2,
        "buttons": [
            {"id": "power", "label": "Power", "sublabel": "On / Off", "icon": "mdi:power", "span": 2, "tone": "accent", "kind": "button", "repeats": 1},
            {"id": "temp_up", "label": "Temp +", "sublabel": "Warmer", "icon": "mdi:thermometer-plus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mode", "label": "Mode", "sublabel": "Cool / Heat", "icon": "mdi:snowflake", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "temp_down", "label": "Temp -", "sublabel": "Cooler", "icon": "mdi:thermometer-minus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "fan", "label": "Fan", "sublabel": "Airflow", "icon": "mdi:fan", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "swing", "label": "Swing", "sublabel": "Louver", "icon": "mdi:arrow-up-down", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "timer", "label": "Timer", "sublabel": "Auto off", "icon": "mdi:clock-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
        ],
    },
    {
        "id": "tv_media",
        "name": "Television",
        "description": "Power, input, mute, volume, channel, and navigation",
        "device_type": "tv",
        "category": "media",
        "icon": "mdi:television",
        "accent": "#3FA7A0",
        "chassis": "handset",
        "columns": 3,
        "buttons": [
            {"id": "power", "label": "Power", "sublabel": "", "icon": "mdi:power", "span": 1, "tone": "accent", "kind": "button", "repeats": 1},
            {"id": "input", "label": "Input", "sublabel": "", "icon": "mdi:import", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mute", "label": "Mute", "sublabel": "", "icon": "mdi:volume-off", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "vol_up", "label": "Vol +", "sublabel": "", "icon": "mdi:volume-plus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "home", "label": "Home", "sublabel": "", "icon": "mdi:home-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "ch_up", "label": "Ch +", "sublabel": "", "icon": "mdi:chevron-up", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "vol_down", "label": "Vol -", "sublabel": "", "icon": "mdi:volume-minus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "back", "label": "Back", "sublabel": "", "icon": "mdi:arrow-left", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "ch_down", "label": "Ch -", "sublabel": "", "icon": "mdi:chevron-down", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
        ],
    },
    {
        "id": "soundbar",
        "name": "Soundbar",
        "description": "Power, source, mute, volume, and sound mode",
        "device_type": "soundbar",
        "category": "audio",
        "icon": "mdi:soundbar",
        "accent": "#8B7CF6",
        "chassis": "compact",
        "columns": 3,
        "buttons": [
            {"id": "power", "label": "Power", "sublabel": "", "icon": "mdi:power", "span": 1, "tone": "accent", "kind": "button", "repeats": 1},
            {"id": "source", "label": "Source", "sublabel": "", "icon": "mdi:audio-input-stereo-minijack", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mute", "label": "Mute", "sublabel": "", "icon": "mdi:volume-off", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "vol_up", "label": "Vol +", "sublabel": "", "icon": "mdi:volume-plus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "eq", "label": "EQ", "sublabel": "", "icon": "mdi:equalizer", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "vol_down", "label": "Vol -", "sublabel": "", "icon": "mdi:volume-minus", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
        ],
    },
    {
        "id": "led_strip",
        "name": "LED Light / Strip",
        "description": "On, off, brightness +/-, scene, and timer",
        "device_type": "led_strip",
        "category": "light",
        "icon": "mdi:led-strip-variant",
        "accent": "#F2B84B",
        "chassis": "compact",
        "columns": 2,
        "buttons": [
            {"id": "on", "label": "On", "sublabel": "", "icon": "mdi:lightbulb-on-outline", "span": 1, "tone": "accent", "kind": "button", "repeats": 1},
            {"id": "off", "label": "Off", "sublabel": "", "icon": "mdi:lightbulb-off-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "bright_up", "label": "Brighter", "sublabel": "", "icon": "mdi:brightness-7", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "bright_down", "label": "Dimmer", "sublabel": "", "icon": "mdi:brightness-5", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "mode", "label": "Scene", "sublabel": "", "icon": "mdi:palette-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
            {"id": "timer", "label": "Timer", "sublabel": "", "icon": "mdi:clock-outline", "span": 1, "tone": "default", "kind": "button", "repeats": 1},
        ],
    },
    {
        "id": "blank",
        "name": "Custom Remote",
        "description": "Start with a clean slate and build your own layout",
        "device_type": "custom",
        "category": "custom",
        "icon": "mdi:remote",
        "accent": "#7C8A99",
        "chassis": "handset",
        "columns": 2,
        "buttons": [
            {"id": "power", "label": "Power", "sublabel": "On / Off", "icon": "mdi:power", "span": 2, "tone": "accent", "kind": "button", "repeats": 1},
        ],
    },
]
