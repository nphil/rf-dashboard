# RF Dashboard: contributor map

Home Assistant custom integration (`rf_dashboard`) for virtual IR remotes, plus its Lovelace cards.
Public repo `github.com/nphil/rf-dashboard`, installed on nphil's HA through the Marketplace.

## Layout

- `custom_components/rf_dashboard/`
  - `__init__.py`: setup, `send_ir` / `learn_ir` services, card resource registration, creates the
    `PowerLinkManager`.
  - `ir_store.py`: saved remotes (`rf_dashboard.ir_remotes` storage); `normalize_remote` is the schema
    (incl. `plug_entity_id`, `plug_cuts_power`). Listeners: `add_listener` (any change),
    `add_sent_listener` (every IR send, from any path).
  - `ir_bridges.py`: bridge discovery, learn and send (Z2M blasters, HA `infrared`, `remote.*`).
  - `ir_library.py`: local IR code library (Flipper-IRDB, SmartIR, uploads).
  - `power_link.py`: smart-plug link. `PowerModel` is the pure state machine (heater levels, ECO
    detection, missed-IR detection); `PowerLink` feeds it from the plug's entities and runs the on/off
    sequences; `PowerLinkManager` keeps one link per remote with a plug and remembers on/off + mode
    across restarts (`rf_dashboard.power_links` storage).
  - `remote.py`: native `remote.*` entity per deployed remote; delegates on/off to the power link.
  - `button.py`: optional per-button entities.
  - `websocket_api.py`: `rf_dashboard/ir/*` commands; `ir/list` and `ir/subscribe` carry each remote's
    `power_link` (entities + live state) and the `plugs` candidates; `ir/power` runs on / off / toggle /
    plug_on / plug_off.
  - `www/`: `ir-dashboard-card.js` (IR tab, wizard, manual builder), `ir-remote-card.js` (remote card,
    plug panel), `ir-device-art.js` (SVG device art; the oil heater art has `data-heat` hooks),
    `rf-dashboard-ui.js` (shared UI helpers).
- `tests/`: pytest with mocks (no running HA).

## Run checks

```bash
PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 /data/home/.cache/kestrel-ha-venv/bin/python -m pytest -p asyncio -q tests
for f in custom_components/rf_dashboard/www/*.js; do node --check "$f"; done
```

## Release and install

1. Bump `version` in `custom_components/rf_dashboard/manifest.json` and `pyproject.toml` (the card
   resource URLs carry `?v=<version>`, so browsers reload the cards).
2. Commit, tag `vX.Y.Z`, push, create a GitHub Release with notes.
3. In HA: Marketplace update/download, then restart HA (Python changed). Follow the HA standing
   rules in `/data/home/Homelabber/.agents/AGENTS.md`; never restart while
   `binary_sensor.master_bed_anyone_in_bed` is on.

## Live setup (nphil's house)

- `remote.dining_room_space_heater` (Dreo OH521 oil radiator, ECO mode) is linked to
  `switch.dining_room_space_heater_outlet` (Third Reality plug with power, voltage, energy). Off
  presses IR Power, then cuts the plug.
- Measured on that heater: ~1420 W (H3), ~875 W (H2), ~580 W (H1) at ~119 V; 1.5-2 W on with the
  display lit; 0.1-0.5 W in standby or with the display auto-dimmed in a dark room. ECO runs H3 for
  ~10 min, then H2, then pauses.
