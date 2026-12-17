# RF Dashboard for Home Assistant

Bridge-agnostic infrared (IR) remote manager, guided learning wizard, manual remote workbench, and tactile virtual remote cards for Home Assistant.

## Features

- **Automatic IR bridge discovery** across:
  - **Zigbee2MQTT IR blasters** (`HOBEIAN ZG-IR01`, `Tuya ZS06`, `Moes UFO-R11`, and similar devices exposing `learn_ir_code`, `learned_ir_code`, and `ir_code_to_send`)
  - **Home Assistant native `infrared` emitters and receivers** (2026.x+ universal raw timings + modulation)
  - **Home Assistant learnable `remote.*` bridges** (Broadlink RM4, Xiaomi Mi IR, Harmony, ESPHome)
- **Hybrid signal capture**: on bridges that emit both a native Tuya/SmartIR code and universal HA `infrared` raw timings, both are captured in one press so remotes stay portable across bridges.
- **3-step Guided Wizard**: pick your bridge and starter template (including a built-in 7-button **Dreo Oil Heater** preset plus Fan, Climate/AC, TV/Media, Soundbar, LED Strip, and Blank Custom), point your remote to teach and test each button live, and deploy straight to the IR tab.
- **First-class Manual Builder**: direct split-pane workbench with live preview, icon picker, button width/order/accent controls, inline Learn/Test, raw code editor (Tuya/SmartIR base64, Pronto hex `0000 ...`, raw microsecond timings JSON), and JSON import/export.
- **Tactile Virtual Remote cards** (`custom:ir-remote-card`): drop any virtual remote onto any other Home Assistant dashboard, or trigger buttons from automations via `rf_dashboard.send_ir` (or optional native `button.*` entities).
- **Smart plug link** (optional, per remote): pick a smart plug that measures power in the remote's builder (**Smart plug**). The remote then:
  - shows its **real on/off state** and live watts instead of guessing (the native `remote.*` entity stops being "assumed state");
  - for an **oil heater**, shows the **heat level** it runs at (H1 600 W / H2 900 W / H3 1500 W, voltage-corrected) and recognises **ECO** mode, which steps its own power down and pauses at the set temperature; today's energy use comes from the plug's energy sensor;
  - makes **Off certain**: Power (and `remote.turn_off`) presses the IR Power button, then switches the plug off, so the heater is off even if the IR signal never reached it. Power on restores the plug, waits for the heater to boot into standby, then presses Power. **Cut power / Restore power** on the card switches only the plug. Turn off "Turning off also cuts power at the plug" to use IR only.
  - How the state is worked out: `custom_components/rf_dashboard/power_link.py` (readings must hold 10 s to count, so ramp samples are ignored; under 1 W a heater is either off or ECO holding temperature with its display dimmed, which is decided from the last Power press and the detected mode).
  - The remote entity gains `plug_entity_id`, `plug`, `power_state` (`heating`, `idle`, `standby`, `cut`, `running`), `heat_level`, `heat_mode` and `state_confirmed` attributes for automations.

## Installation (Home Assistant Marketplace / HACS)

1. Open **Settings -> Marketplace** (or HACS) and add `https://github.com/nphil/rf-dashboard` as a custom **Integration** repository.
2. Download **RF Dashboard** and restart Home Assistant.
3. Go to **Settings -> Devices & Services -> Add Integration** and add **RF Dashboard**.
4. Add a panel view to your dashboard using `type: custom:ir-dashboard-card` (recommended icon: `mdi:remote`), or place individual remotes anywhere with:

```yaml
type: custom:ir-remote-card
remote_id: rem_xxxxxxxx
```
