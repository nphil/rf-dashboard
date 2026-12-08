"""Constants and starter remote presets for RF Dashboard."""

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

ACCENT_SWATCHES: list[dict[str, str]] = [
    {"id": "ember", "label": "Ember", "color": "#E87B35"},
    {"id": "sky", "label": "Sky", "color": "#38BDF8"},
    {"id": "teal", "label": "Teal", "color": "#3FA7A0"},
    {"id": "amber", "label": "Amber", "color": "#F2B84B"},
    {"id": "violet", "label": "Violet", "color": "#8B7CF6"},
    {"id": "sage", "label": "Sage", "color": "#5DA271"},
]

BUILT_IN_PRESETS: list[dict[str, Any]] = [
    {
        "id": "dreo_oil_heater",
        "name": "Dreo Oil Heater",
        "description": "7-button oil-filled radiator handset (Power, +, Mode, -, Timer, Display, Mute)",
        "category": "heater",
        "icon": "mdi:radiator",
        "accent": "#E87B35",
        "chassis": "handset",
        "columns": 2,
        "buttons": [
            {
                "id": "power",
                "label": "Power",
                "sublabel": "On / Off",
                "icon": "mdi:power",
                "span": 2,
                "tone": "accent",
                "kind": "button",
                "repeats": 1,
            },
            {
                "id": "level_up",
                "label": "Increase",
                "sublabel": "Level / Temp +",
                "icon": "mdi:plus",
                "span": 1,
                "tone": "default",
                "kind": "button",
                "repeats": 1,
            },
            {
                "id": "mode",
                "label": "Mode",
                "sublabel": "Heat / ECO",
                "icon": "mdi:heat-wave",
                "span": 1,
                "tone": "default",
                "kind": "button",
                "repeats": 1,
            },
            {
                "id": "level_down",
                "label": "Decrease",
                "sublabel": "Level / Temp -",
                "icon": "mdi:minus",
                "span": 1,
                "tone": "default",
                "kind": "button",
                "repeats": 1,
            },
            {
                "id": "timer",
                "label": "Timer",
                "sublabel": "Auto off",
                "icon": "mdi:clock-outline",
                "span": 1,
                "tone": "default",
                "kind": "button",
                "repeats": 1,
            },
            {
                "id": "display",
                "label": "Display",
                "sublabel": "Lights on/off",
                "icon": "mdi:lightbulb-outline",
                "span": 1,
                "tone": "default",
                "kind": "button",
                "repeats": 1,
            },
            {
                "id": "mute",
                "label": "Mute",
                "sublabel": "Sound on/off",
                "icon": "mdi:volume-off",
                "span": 1,
                "tone": "default",
                "kind": "button",
                "repeats": 1,
            },
        ],
    },
    {
        "id": "fan",
        "name": "Tower / Room Fan",
        "description": "Power, speed +/-, oscillation, mode, timer, and display",
        "category": "fan",
        "icon": "mdi:fan",
        "accent": "#38BDF8",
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
        "name": "Climate / AC Unit",
        "description": "Power, temperature +/-, mode, fan speed, swing, and timer",
        "category": "climate",
        "icon": "mdi:air-conditioner",
        "accent": "#F2B84B",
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
        "name": "TV / Media",
        "description": "Power, input, mute, volume, channel, and quick navigation",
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
        "name": "Soundbar / Audio",
        "description": "Power, source, mute, volume, bass, and sound mode",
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
        "description": "On, off, brightness +/-, warm/cool, and scene mode",
        "category": "light",
        "icon": "mdi:led-strip-variant",
        "accent": "#5DA271",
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
        "name": "Blank Custom Remote",
        "description": "Start fresh with one Power button and build your own layout",
        "category": "custom",
        "icon": "mdi:remote",
        "accent": "#E87B35",
        "chassis": "handset",
        "columns": 2,
        "buttons": [
            {"id": "power", "label": "Power", "sublabel": "On / Off", "icon": "mdi:power", "span": 2, "tone": "accent", "kind": "button", "repeats": 1},
        ],
    },
]
