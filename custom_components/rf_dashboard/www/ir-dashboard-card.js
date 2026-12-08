// IR Dashboard custom Lovelace card — the IR tab of RF Dashboard.
// Zero-dependency ES module + Shadow DOM. Shares ./rf-dashboard-ui.js with the RF and
// Bluetooth views and embeds ./ir-remote-card.js for live virtual remote cards and previews.

const CARD_TAG = 'ir-dashboard-card';
const VERSION_QUERY = new URL(import.meta.url).search;

let uiPromise = null;
let remoteCardPromise = null;

function loadUi() {
  if (!uiPromise) {
    uiPromise = import(new URL(`./rf-dashboard-ui.js${VERSION_QUERY}`, import.meta.url).href).catch((err) => {
      uiPromise = null;
      throw err;
    });
  }
  return uiPromise;
}

function loadRemoteCard() {
  if (!remoteCardPromise) {
    remoteCardPromise = import(new URL(`./ir-remote-card.js${VERSION_QUERY}`, import.meta.url).href).catch((err) => {
      remoteCardPromise = null;
      throw err;
    });
  }
  return remoteCardPromise;
}

const ADAPTER_LABELS = {
  z2m_hybrid: 'Zigbee2MQTT + Native IR',
  z2m_tuya: 'Zigbee2MQTT IR',
  ha_infrared: 'Native HA Infrared',
  ha_remote: 'HA Remote Bridge',
};

const QUICK_ICONS = [
  'mdi:power', 'mdi:plus', 'mdi:minus', 'mdi:heat-wave', 'mdi:radiator',
  'mdi:clock-outline', 'mdi:lightbulb-outline', 'mdi:lightbulb-on-outline',
  'mdi:lightbulb-off-outline', 'mdi:volume-off', 'mdi:volume-plus', 'mdi:volume-minus',
  'mdi:fan', 'mdi:fan-plus', 'mdi:fan-minus', 'mdi:weather-windy',
  'mdi:thermometer-plus', 'mdi:thermometer-minus', 'mdi:snowflake', 'mdi:fire',
  'mdi:arrow-left-right', 'mdi:arrow-up-down', 'mdi:chevron-up', 'mdi:chevron-down',
  'mdi:chevron-left', 'mdi:chevron-right', 'mdi:check-circle-outline', 'mdi:home-outline',
  'mdi:arrow-left', 'mdi:menu', 'mdi:import', 'mdi:play-pause',
  'mdi:brightness-7', 'mdi:brightness-5', 'mdi:palette-outline', 'mdi:equalizer',
  'mdi:remote', 'mdi:sleep', 'mdi:lock-outline', 'mdi:gesture-tap-button',
];

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function newBtnId() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return 'btn_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function signalSummary(signal) {
  if (!signal) return 'Not learned';
  const parts = [];
  if (signal.code) parts.push('IR code');
  if (Array.isArray(signal.timings) && signal.timings.length) {
    parts.push(`${signal.timings.length} timings`);
  }
  if (signal.pronto) parts.push('Pronto hex');
  if (signal.remote_command) {
    parts.push(signal.remote_device ? `${signal.remote_device}/${signal.remote_command}` : signal.remote_command);
  }
  return parts.join(' + ') || 'Learned';
}

function parseManualCodeInput(rawText, existing) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  // 1. Raw timings JSON array or comma/space-separated signed integers
  if (text.startsWith('[') && text.endsWith(']')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length >= 4 && parsed.every((n) => Number.isFinite(Number(n)))) {
        return {
          format: 'raw_timings',
          timings: parsed.map((n) => Math.round(Number(n))),
          modulation: existing?.modulation || 38000,
          captured_at: new Date().toISOString(),
        };
      }
    } catch {
      /* fall through */
    }
  }

  // 2. Pronto CCF hex (starts with 0000 and space-separated 4-hex words)
  if (/^0000(\s+[0-9a-fA-F]{4}){5,}$/.test(text)) {
    return {
      format: 'pronto',
      pronto: text.replace(/\s+/g, ' '),
      modulation: existing?.modulation || 38000,
      captured_at: new Date().toISOString(),
    };
  }

  // 3. Default: Tuya / SmartIR / Broadlink base64 code string
  return {
    format: 'tuya_b64',
    code: text,
    modulation: existing?.modulation || 38000,
    captured_at: new Date().toISOString(),
  };
}

function serializeSignalForInput(signal) {
  if (!signal) return '';
  if (signal.code) return signal.code;
  if (signal.pronto) return signal.pronto;
  if (Array.isArray(signal.timings) && signal.timings.length) {
    return JSON.stringify(signal.timings);
  }
  return '';
}

function copyTextSafe(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Promise.resolve(ok);
  } catch {
    return Promise.resolve(false);
  }
}

const CARD_CSS = `
.ir-bridges-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 14px;
}
.ir-bridge-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--r-well);
  background: var(--c-recess);
  box-shadow: var(--e-well);
  border: 1px solid color-mix(in srgb, var(--c-ink) 7%, transparent);
  min-width: 0;
}
.ir-bridge-card[data-selected="true"] {
  border-color: var(--c-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-accent) 22%, transparent);
}
.ir-bridge-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.ir-bridge-id {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.ir-bridge-name {
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-bridge-model {
  font-size: 12.5px;
  line-height: 17px;
  color: var(--c-muted);
}
.ir-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ir-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--c-ink);
  background: color-mix(in srgb, var(--c-ink) 7%, transparent);
  font-variant-numeric: tabular-nums;
}
.ir-pill ha-icon { --mdc-icon-size: 14px; color: var(--c-muted); }
.ir-pill.muted { color: var(--c-muted); }
.ir-bridge-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 2px;
}

/* Remotes Gallery */
.ir-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 306px), 1fr));
  gap: 18px;
  align-items: stretch;
}
.ir-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

/* Starter Empty State */
.ir-starter {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 16px;
}
.ir-starter-hero {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 16px;
  padding: 20px;
  border-radius: var(--r-well);
  background:
    radial-gradient(ellipse 75% 65% at 90% 10%, color-mix(in srgb, #E87B35 16%, transparent), transparent 70%),
    var(--c-recess);
  box-shadow: var(--e-well);
  border: 1px solid color-mix(in srgb, #E87B35 28%, transparent);
}
.ir-starter-title {
  font-size: 18px;
  line-height: 24px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.ir-starter-body {
  font-size: 13.5px;
  line-height: 20px;
  color: var(--c-muted);
  margin-top: 4px;
}
.ir-starter-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.ir-starter-alt {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ir-starter-tile {
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
  background: var(--c-recess);
  color: var(--c-ink);
  border-radius: var(--r-well);
  padding: 15px 16px;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 14px;
  cursor: pointer;
  flex: 1 1 auto;
  transition: border-color 150ms ease, background-color 150ms ease;
}
.ir-starter-tile:hover {
  border-color: var(--c-accent);
  background: color-mix(in srgb, var(--c-accent) 7%, var(--c-recess));
}
.ir-starter-tile-ic {
  width: 40px;
  height: 40px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  background: var(--c-surface);
  box-shadow: var(--e-key);
  color: var(--c-accent);
  flex: none;
}
.ir-starter-tile-ic ha-icon { --mdc-icon-size: 21px; }
.ir-starter-tile-t { font-size: 14.5px; font-weight: 600; }
.ir-starter-tile-s { font-size: 12.5px; color: var(--c-muted); margin-top: 2px; line-height: 17px; }

/* Dialogs */
dialog.ir-dlg {
  border: 1px solid color-mix(in srgb, var(--c-ink) 14%, transparent);
  padding: 0;
  color: var(--c-ink);
  border-radius: var(--r-module);
  background: var(--ha-dialog-surface-background, var(--c-surface));
  box-shadow: 0 28px 72px rgba(0, 0, 0, 0.42);
  width: min(860px, calc(100vw - 24px));
  max-height: calc(100vh - 32px);
  overflow: hidden;
  display: none;
  flex-direction: column;
}
dialog.ir-dlg[open] { display: flex; }
dialog.ir-dlg.ir-dlg-manual { width: min(1020px, calc(100vw - 24px)); }
dialog.ir-dlg.ir-dlg-sm { width: min(500px, calc(100vw - 24px)); }
dialog.ir-dlg::backdrop {
  background: rgba(8, 12, 18, 0.54);
  backdrop-filter: blur(4px);
}
.ir-dlg-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 22px;
  border-bottom: 1px solid var(--c-line);
  flex: none;
}
.ir-dlg-head-l {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.ir-dlg-title {
  font-size: 18px;
  line-height: 24px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.ir-dlg-head-r {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.ir-close-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--c-muted);
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ir-close-btn:hover { background: color-mix(in srgb, var(--c-ink) 8%, transparent); color: var(--c-ink); }
.ir-dlg-body {
  padding: 20px 22px;
  overflow-y: auto;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.ir-dlg-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 14px 22px;
  border-top: 1px solid var(--c-line);
  background: color-mix(in srgb, var(--c-ink) 2.5%, var(--c-surface));
  flex: none;
}
.ir-dlg-foot-r {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

/* Stepper */
.ir-steps {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 22px;
  border-bottom: 1px solid var(--c-line);
  background: color-mix(in srgb, var(--c-ink) 2%, var(--c-surface));
  overflow-x: auto;
  flex: none;
}
.ir-step {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px 5px 7px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: var(--c-muted);
  white-space: nowrap;
}
.ir-step-num {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 600;
  background: color-mix(in srgb, var(--c-ink) 10%, transparent);
  color: var(--c-muted);
}
.ir-step[data-state="active"] {
  background: color-mix(in srgb, var(--c-accent) 14%, transparent);
  color: var(--c-ink);
}
.ir-step[data-state="active"] .ir-step-num {
  background: var(--c-accent);
  color: var(--c-on-accent);
}
.ir-step[data-state="done"] {
  color: var(--c-ok);
}
.ir-step[data-state="done"] .ir-step-num {
  background: var(--c-ok);
  color: #ffffff;
}
.ir-step-line {
  width: 18px;
  height: 1px;
  background: var(--c-line);
  flex: none;
}

/* Form Controls */
.ir-field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.ir-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.ir-field.full { grid-column: 1 / -1; }
.ir-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--c-muted);
}
.ir-input, .ir-select, .ir-textarea {
  font: inherit;
  font-size: 14px;
  color: var(--c-ink);
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 15%, transparent);
  border-radius: 10px;
  padding: 9px 12px;
  width: 100%;
  min-width: 0;
}
.ir-input:focus, .ir-select:focus, .ir-textarea:focus {
  outline: none;
  border-color: var(--c-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-accent) 22%, transparent);
}
.ir-textarea {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 18px;
  resize: vertical;
}

/* Preset Picker Cards */
.ir-preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 195px), 1fr));
  gap: 10px;
}
.ir-preset-btn {
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--c-ink) 12%, transparent);
  background: var(--c-recess);
  color: var(--c-ink);
  border-radius: 12px;
  padding: 12px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.ir-preset-btn:hover { border-color: var(--c-accent); }
.ir-preset-btn[data-selected="true"] {
  border-color: var(--c-accent);
  background: color-mix(in srgb, var(--c-accent) 11%, var(--c-recess));
  box-shadow: 0 0 0 1px var(--c-accent);
}
.ir-preset-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ir-preset-ic {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  display: grid;
  place-items: center;
}
.ir-preset-ic ha-icon { --mdc-icon-size: 18px; }
.ir-preset-cnt { font-size: 11.5px; color: var(--c-muted); font-variant-numeric: tabular-nums; }
.ir-preset-name { font-size: 13.5px; font-weight: 600; }
.ir-preset-desc { font-size: 12px; line-height: 16px; color: var(--c-muted); }

/* Swatches */
.ir-swatches {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ir-swatch {
  appearance: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
  transition: transform 120ms ease;
}
.ir-swatch:hover { transform: scale(1.08); }
.ir-swatch[data-selected="true"] {
  border-color: var(--c-ink);
  box-shadow: 0 0 0 2px var(--c-surface) inset;
}

/* Wizard Step 2: Two-column Teach & Test */
.ir-teach-layout {
  display: grid;
  grid-template-columns: minmax(250px, 0.88fr) minmax(0, 1.12fr);
  gap: 20px;
  align-items: start;
}
.ir-teach-station {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: 14px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 9%, transparent);
}
.ir-station-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.ir-station-btn-id {
  display: flex;
  align-items: center;
  gap: 11px;
}
.ir-station-ic {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: var(--c-surface);
  box-shadow: var(--e-key);
  color: var(--c-accent);
}
.ir-station-ic ha-icon { --mdc-icon-size: 22px; }
.ir-station-title { font-size: 17px; font-weight: 600; }
.ir-station-sub { font-size: 13px; color: var(--c-muted); margin-top: 1px; }

/* Listening Pulse Ring */
.ir-listen-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 20px 16px;
  border-radius: 12px;
  background: var(--c-surface);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
}
.ir-listen-ring {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--c-accent);
  background: color-mix(in srgb, var(--c-accent) 14%, transparent);
}
.ir-listen-ring ha-icon { --mdc-icon-size: 28px; }
.ir-listen-ring::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid var(--c-accent);
  animation: ir-radar 1.5s ease-out infinite;
}
@keyframes ir-radar {
  0% { transform: scale(1); opacity: 0.7; }
  100% { transform: scale(1.65); opacity: 0; }
}
.ir-listen-timer {
  font-size: 13px;
  font-weight: 600;
  color: var(--c-accent);
  font-variant-numeric: tabular-nums;
}

.ir-captured-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--c-ok) 10%, var(--c-surface));
  border: 1px solid color-mix(in srgb, var(--c-ok) 32%, transparent);
}
.ir-captured-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.ir-captured-meta {
  font-size: 12.5px;
  color: var(--c-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  word-break: break-all;
}
.ir-row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ir-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13.5px;
}
.ir-error-banner {
  padding: 10px 13px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 18px;
  color: var(--c-down);
  background: color-mix(in srgb, var(--c-down) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--c-down) 28%, transparent);
}

/* Wizard Step 3: Review & Deploy */
.ir-review-layout {
  display: grid;
  grid-template-columns: minmax(260px, 0.92fr) minmax(0, 1.08fr);
  gap: 20px;
  align-items: start;
}
.ir-review-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: 14px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 9%, transparent);
}

/* Manual Builder Workbench */
.ir-manual-layout {
  display: grid;
  grid-template-columns: minmax(270px, 320px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.ir-manual-left {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ir-manual-settings {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 9%, transparent);
}
.ir-manual-right {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.ir-btn-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ir-btn-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
}
.ir-btn-row[data-learning="true"] {
  border-color: var(--c-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-accent) 20%, transparent);
}
.ir-btn-row-main {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.ir-order-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ir-mini-btn {
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--c-ink) 12%, transparent);
  background: var(--c-surface);
  color: var(--c-ink);
  border-radius: 8px;
  height: 32px;
  padding: 0 9px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
}
.ir-mini-btn ha-icon { --mdc-icon-size: 16px; }
.ir-mini-btn:hover:not(:disabled) { border-color: var(--c-accent); }
.ir-mini-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ir-mini-btn.icon-only { width: 32px; padding: 0; }
.ir-mini-btn.tiny { height: 22px; width: 24px; padding: 0; border-radius: 6px; }
.ir-mini-btn.tiny ha-icon { --mdc-icon-size: 14px; }
.ir-mini-btn.active {
  background: color-mix(in srgb, var(--c-accent) 16%, var(--c-surface));
  border-color: var(--c-accent);
  color: var(--c-accent);
}
.ir-mini-btn.danger:hover { border-color: var(--c-down); color: var(--c-down); }

.ir-inline-input {
  font: inherit;
  font-size: 13.5px;
  color: var(--c-ink);
  background: var(--c-surface);
  border: 1px solid color-mix(in srgb, var(--c-ink) 13%, transparent);
  border-radius: 8px;
  padding: 6px 9px;
  min-width: 90px;
  flex: 1 1 110px;
}
.ir-inline-input:focus { outline: none; border-color: var(--c-accent); }

.ir-code-drawer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 9px;
  background: var(--c-surface);
  border: 1px solid var(--c-line);
}
.ir-icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(36px, 1fr));
  gap: 5px;
  padding: 8px;
  border-radius: 9px;
  background: var(--c-surface);
  border: 1px solid var(--c-line);
}
.ir-icon-pick {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--c-ink);
  width: 36px;
  height: 36px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ir-icon-pick:hover { background: color-mix(in srgb, var(--c-accent) 12%, transparent); }
.ir-icon-pick[data-selected="true"] {
  border-color: var(--c-accent);
  background: color-mix(in srgb, var(--c-accent) 16%, transparent);
  color: var(--c-accent);
}
.ir-code-pre {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--c-recess);
  border: 1px solid var(--c-line);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 18px;
  overflow-x: auto;
  user-select: all;
  white-space: pre-wrap;
  word-break: break-all;
}

@container (max-width: 780px) {
  .ir-starter, .ir-teach-layout, .ir-review-layout, .ir-manual-layout {
    grid-template-columns: 1fr;
  }
  .ir-field-grid { grid-template-columns: 1fr; }
}
@media (max-width: 780px) {
  .ir-starter, .ir-teach-layout, .ir-review-layout, .ir-manual-layout {
    grid-template-columns: 1fr;
  }
  .ir-field-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .ir-listen-ring::after { animation: none !important; }
}
`;

class IrDashboardCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._hass = null;
    this._ui = null;
    this._bridges = [];
    this._remotes = [];
    this._presets = [];
    this._accents = [];
    this._loading = true;
    this._loadError = '';
    this._filterStatus = 'all'; // all | deployed | drafts
    this._filterBridge = 'all';
    this._unsub = null;
    this._learnTimer = null;
    this._learnCountdown = 0;

    // Active dialog states
    this._wizard = null;
    this._manual = null;
    this._quickTeach = null;
    this._sniffer = null;
    this._yamlRemote = null;
  }

  setConfig() {
    // Panel view card needs no configuration.
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) {
      this._bootstrap();
    }
  }

  getCardSize() {
    return 8;
  }

  connectedCallback() {
    if (this._hass && !this._ui) {
      this._bootstrap();
    }
  }

  disconnectedCallback() {
    this._clearLearnTimer();
    if (this._unsub) {
      try { this._unsub(); } catch { /* ignore */ }
      this._unsub = null;
    }
  }

  async _bootstrap() {
    try {
      const [ui] = await Promise.all([loadUi(), loadRemoteCard()]);
      this._ui = ui;
      this._buildShell();
      await this._refresh();
      if (!this._unsub && this._hass?.connection?.subscribeMessage) {
        this._unsub = await this._hass.connection.subscribeMessage(
          (ev) => {
            if (Array.isArray(ev?.bridges)) this._bridges = ev.bridges;
            if (Array.isArray(ev?.remotes)) this._remotes = ev.remotes;
            this._renderMain();
          },
          { type: 'rf_dashboard/ir/subscribe' },
        );
      }
    } catch (err) {
      this._loadError = err?.message || 'Failed to load IR Dashboard.';
      this._loading = false;
      this._renderFallbackError();
    }
  }

  _renderFallbackError() {
    const root = this.shadowRoot;
    root.innerHTML = '';
    const box = document.createElement('div');
    box.style.cssText = 'padding:24px;font-family:system-ui,sans-serif;';
    box.textContent = this._loadError || 'Unable to initialize IR Dashboard.';
    root.appendChild(box);
  }

  async _refresh() {
    if (!this._hass) return;
    this._loading = true;
    this._loadError = '';
    this._renderMain();
    try {
      const res = await this._hass.callWS({ type: 'rf_dashboard/ir/list' });
      this._bridges = res?.bridges || [];
      this._remotes = res?.remotes || [];
      this._presets = res?.presets || [];
      this._accents = res?.accents || [
        { id: 'ember', label: 'Ember', color: '#E87B35' },
        { id: 'sky', label: 'Sky', color: '#38BDF8' },
        { id: 'teal', label: 'Teal', color: '#3FA7A0' },
        { id: 'amber', label: 'Amber', color: '#F2B84B' },
        { id: 'violet', label: 'Violet', color: '#8B7CF6' },
      ];
      this._loading = false;
    } catch (err) {
      this._loading = false;
      this._loadError = err?.message || 'Could not reach the RF Dashboard integration. Ensure it is installed and loaded.';
    }
    this._renderMain();
  }

  _buildShell() {
    const { h, icon, UI_CSS, createVerdict } = this._ui;
    const root = this.shadowRoot;
    while (root.firstChild) root.removeChild(root.firstChild);

    const style = document.createElement('style');
    style.textContent = UI_CSS + '\n' + CARD_CSS;
    root.appendChild(style);

    this._verdict = createVerdict('mdi:remote');
    this._verdict.aside.append(
      h('button', {
        class: 'ui-btn ui-btn-primary',
        type: 'button',
        on: { click: () => this._openWizard() },
      }, icon('mdi:magic-staff'), 'Add remote'),
      h('button', {
        class: 'ui-btn',
        type: 'button',
        on: { click: () => this._openManual() },
      }, icon('mdi:tune-vertical'), 'Manual builder'),
    );

    this._bridgesBody = h('div', {});
    this._bridgesCount = h('span', { class: 'ui-sub' });
    this._bridgesModule = h('section', { class: 'ui-module' },
      h('header', { class: 'ui-module-head' },
        h('h2', { class: 'ui-module-title' }, icon('mdi:access-point'), 'IR bridges', this._bridgesCount),
        h('div', { class: 'ir-row-actions' },
          h('button', {
            class: 'ui-btn ui-btn-quiet',
            type: 'button',
            on: { click: () => this._refresh() },
          }, icon('mdi:refresh'), 'Refresh'),
        ),
      ),
      this._bridgesBody,
    );

    this._remotesBody = h('div', {});
    this._remotesCount = h('span', { class: 'ui-sub' });
    this._remotesFilterHost = h('div', { class: 'ir-filters' });
    this._remotesModule = h('section', { class: 'ui-module' },
      h('header', { class: 'ui-module-head' },
        h('h2', { class: 'ui-module-title' }, icon('mdi:remote-tv'), 'Virtual remotes', this._remotesCount),
        this._remotesFilterHost,
      ),
      this._remotesBody,
    );

    this._errorHost = h('div', { hidden: true });

    // Native top-layer dialogs
    this._wizardDlg = h('dialog', { class: 'ir-dlg' });
    this._manualDlg = h('dialog', { class: 'ir-dlg ir-dlg-manual' });
    this._quickDlg = h('dialog', { class: 'ir-dlg ir-dlg-sm' });
    this._snifferDlg = h('dialog', { class: 'ir-dlg ir-dlg-sm' });
    this._yamlDlg = h('dialog', { class: 'ir-dlg ir-dlg-sm' });

    const cancelOnClose = () => this._cancelActiveLearn();
    this._wizardDlg.addEventListener('close', cancelOnClose);
    this._manualDlg.addEventListener('close', cancelOnClose);
    this._quickDlg.addEventListener('close', cancelOnClose);
    this._snifferDlg.addEventListener('close', cancelOnClose);

    const shell = h('div', { class: 'ui-shell' },
      this._verdict.el,
      this._errorHost,
      this._remotesModule,
      this._bridgesModule,
    );

    root.append(shell, this._wizardDlg, this._manualDlg, this._quickDlg, this._snifferDlg, this._yamlDlg);
  }

  _defaultBridgeId() {
    const online = this._bridges.find((b) => b.online);
    return (online || this._bridges[0])?.bridge_id || '';
  }

  _bridgeById(id) {
    return this._bridges.find((b) => b.bridge_id === id) || null;
  }

  _renderMain() {
    if (!this._ui || !this._verdict) return;
    const { h, clear, icon, lamp, chip, createSegmented } = this._ui;

    // Error banner
    clear(this._errorHost);
    if (this._loadError) {
      this._errorHost.hidden = false;
      this._errorHost.append(h('div', { class: 'ir-error-banner', text: this._loadError }));
    } else {
      this._errorHost.hidden = true;
    }

    // Verdict
    const onlineBridges = this._bridges.filter((b) => b.online);
    const deployedRemotes = this._remotes.filter((r) => r.deployed !== false);
    const draftRemotes = this._remotes.filter((r) => r.deployed === false);

    if (this._loading) {
      this._verdict.set({ level: 'unknown', title: 'Checking IR bridges…', body: 'Discovering Zigbee, native infrared, and remote bridges.' });
    } else if (this._loadError) {
      this._verdict.set({ level: 'down', title: 'IR backend unavailable', body: this._loadError });
    } else if (this._bridges.length === 0) {
      this._verdict.set({
        level: 'watch',
        title: 'No IR bridges found',
        body: 'Pair a Zigbee2MQTT IR blaster, ESPHome infrared device, or Broadlink remote to start teaching devices.',
      });
    } else if (onlineBridges.length === 0) {
      this._verdict.set({
        level: 'down',
        title: 'IR bridges are offline',
        body: `${this._bridges.length} bridge${this._bridges.length === 1 ? '' : 's'} discovered, none currently reachable.`,
      });
    } else {
      const bWord = `${onlineBridges.length} of ${this._bridges.length} bridge${this._bridges.length === 1 ? '' : 's'} online`;
      const rWord = deployedRemotes.length
        ? `${deployedRemotes.length} virtual remote${deployedRemotes.length === 1 ? '' : 's'} deployed`
        : 'ready to teach your first remote';
      const first = onlineBridges[0];
      const tel = first.telemetry || {};
      const sensorNote = tel.temperature !== undefined
        ? ` — ${first.name} at ${Math.round(Number(tel.temperature) * 10) / 10}${tel.temperature_unit || ''}${tel.humidity !== undefined ? `, ${Math.round(Number(tel.humidity))}%` : ''}`
        : '';
      this._verdict.set({
        level: onlineBridges.length < this._bridges.length ? 'watch' : 'ok',
        title: onlineBridges.length < this._bridges.length ? 'Some IR bridges offline' : 'IR ready',
        body: `${bWord}, ${rWord}${sensorNote}.`,
      });
    }

    // Bridges module
    clear(this._bridgesBody);
    this._bridgesCount.textContent = this._bridges.length ? `${this._bridges.length} discovered` : '';
    if (!this._bridges.length && !this._loading) {
      this._bridgesBody.append(h('p', {
        class: 'ui-empty',
        text: 'Any Zigbee2MQTT IR blaster (HOBEIAN ZG-IR01, Tuya ZS06, Moes UFO-R11), native Home Assistant infrared emitter, or learnable remote entity appears here automatically.',
      }));
    } else if (this._bridges.length) {
      const grid = h('div', { class: 'ir-bridges-grid' });
      for (const b of this._bridges) {
        const remoteCount = this._remotes.filter((r) => r.bridge_id === b.bridge_id).length;
        const pills = h('div', { class: 'ir-pills' });
        pills.append(h('span', { class: 'ir-pill muted' }, ADAPTER_LABELS[b.adapter] || b.adapter));
        if (b.telemetry?.temperature !== undefined) {
          pills.append(h('span', { class: 'ir-pill' }, icon('mdi:thermometer'), `${Math.round(Number(b.telemetry.temperature) * 10) / 10}${b.telemetry.temperature_unit || ''}`));
        }
        if (b.telemetry?.humidity !== undefined) {
          pills.append(h('span', { class: 'ir-pill' }, icon('mdi:water-percent'), `${Math.round(Number(b.telemetry.humidity))}%`));
        }
        if (b.telemetry?.battery !== undefined) {
          pills.append(h('span', { class: 'ir-pill' }, icon('mdi:battery'), `${Math.round(Number(b.telemetry.battery))}%`));
        }
        if (b.capabilities?.supports_raw_timings) {
          pills.append(h('span', { class: 'ir-pill muted' }, icon('mdi:waveform'), 'Raw timings'));
        }

        const card = h('div', {
          class: 'ir-bridge-card',
          dataset: { selected: String(this._filterBridge === b.bridge_id) },
        },
          h('div', { class: 'ir-bridge-top' },
            h('div', { class: 'ir-bridge-id' },
              lamp(b.online ? 'ok' : 'down'),
              h('div', {},
                h('div', { class: 'ir-bridge-name', text: b.name }),
                h('div', { class: 'ir-bridge-model', text: [b.manufacturer, b.model].filter(Boolean).join(' ') || 'IR bridge' }),
              ),
            ),
            chip(b.online ? 'ok' : 'down', b.online ? 'Online' : 'Offline'),
          ),
          pills,
          h('div', { class: 'ir-bridge-foot' },
            h('span', { class: 'ui-meta', text: `${remoteCount} remote${remoteCount === 1 ? '' : 's'} assigned` }),
            h('div', { class: 'ir-row-actions' },
              b.capabilities?.can_learn
                ? h('button', {
                    class: 'ir-mini-btn',
                    type: 'button',
                    disabled: !b.online,
                    on: { click: () => this._openSniffer(b) },
                  }, icon('mdi:radar'), 'Test learn')
                : null,
              h('button', {
                class: 'ir-mini-btn active',
                type: 'button',
                on: { click: () => this._openWizard({ bridgeId: b.bridge_id }) },
              }, icon('mdi:plus'), 'Add device'),
            ),
          ),
        );
        grid.append(card);
      }
      this._bridgesBody.append(grid);
    }

    // Virtual Remotes filters & gallery
    clear(this._remotesFilterHost);
    clear(this._remotesBody);
    this._remotesCount.textContent = this._remotes.length ? `${deployedRemotes.length} deployed${draftRemotes.length ? `, ${draftRemotes.length} draft` : ''}` : '';

    if (this._remotes.length > 0) {
      if (draftRemotes.length > 0) {
        const seg = createSegmented('Filter remotes', [
          ['all', `All (${this._remotes.length})`],
          ['deployed', `Deployed (${deployedRemotes.length})`],
          ['drafts', `Drafts (${draftRemotes.length})`],
        ], this._filterStatus, (id) => {
          this._filterStatus = id;
          this._renderMain();
        });
        this._remotesFilterHost.append(seg.el);
      }
      if (this._bridges.length > 1) {
        const bOpts = [['all', 'All bridges'], ...this._bridges.map((b) => [b.bridge_id, b.area || b.name])];
        const bSeg = createSegmented('Filter by bridge', bOpts, this._filterBridge, (id) => {
          this._filterBridge = id;
          this._renderMain();
        });
        this._remotesFilterHost.append(bSeg.el);
      }
    }

    const visible = this._remotes.filter((r) => {
      if (this._filterStatus === 'deployed' && r.deployed === false) return false;
      if (this._filterStatus === 'drafts' && r.deployed !== false) return false;
      if (this._filterBridge !== 'all' && r.bridge_id !== this._filterBridge) return false;
      return true;
    });

    if (this._remotes.length === 0 && !this._loading) {
      // Starter empty state featuring Dreo Oil Heater preset + Wizard + Manual Builder
      const dreoPreset = this._presets.find((p) => p.id === 'dreo_oil_heater') || this._presets[0];
      const starter = h('div', { class: 'ir-starter' },
        h('div', { class: 'ir-starter-hero' },
          h('div', {},
            h('div', { class: 'ir-starter-title', text: 'Create your first virtual remote' }),
            h('p', {
              class: 'ir-starter-body',
              text: 'Pick a device template, aim your physical remote at your IR bridge to teach and test each button, then deploy a clean virtual handset right here.',
            }),
          ),
          h('div', { class: 'ir-starter-actions' },
            dreoPreset
              ? h('button', {
                  class: 'ui-btn ui-btn-primary',
                  type: 'button',
                  on: { click: () => this._openWizard({ presetId: dreoPreset.id }) },
                }, icon('mdi:radiator'), 'Set up Dreo Oil Heater')
              : null,
            h('button', {
              class: 'ui-btn',
              type: 'button',
              on: { click: () => this._openWizard() },
            }, icon('mdi:magic-staff'), 'Start guided wizard'),
          ),
        ),
        h('div', { class: 'ir-starter-alt' },
          h('button', {
            class: 'ir-starter-tile',
            type: 'button',
            on: { click: () => this._openManual() },
          },
            h('span', { class: 'ir-starter-tile-ic' }, icon('mdi:tune-vertical')),
            h('span', {},
              h('div', { class: 'ir-starter-tile-t', text: 'Manual remote builder' }),
              h('div', { class: 'ir-starter-tile-s', text: 'Skip the wizard. Edit every button, paste Tuya/SmartIR/Pronto codes, or import JSON directly.' }),
            ),
          ),
          h('button', {
            class: 'ir-starter-tile',
            type: 'button',
            disabled: onlineBridges.length === 0,
            on: { click: () => onlineBridges[0] && this._openSniffer(onlineBridges[0]) },
          },
            h('span', { class: 'ir-starter-tile-ic' }, icon('mdi:radar')),
            h('span', {},
              h('div', { class: 'ir-starter-tile-t', text: 'Test IR receiver' }),
              h('div', { class: 'ir-starter-tile-s', text: 'Verify your IR bridge hears your physical remote and inspect raw codes before building.' }),
            ),
          ),
        ),
      );
      this._remotesBody.append(starter);
    } else if (visible.length === 0) {
      this._remotesBody.append(h('p', { class: 'ui-empty', text: 'No remotes match this filter.' }));
    } else {
      const gallery = h('div', { class: 'ir-gallery' });
      for (const remote of visible) {
        const card = document.createElement('ir-remote-card');
        card.data = {
          hass: this._hass,
          remote,
          bridge: this._bridgeById(remote.bridge_id) || this._bridges[0] || null,
          mode: 'control',
          callbacks: {
            onEdit: (rem) => this._openManual(rem),
            onWizard: (rem) => this._openWizard({ existing: rem, startStep: 2 }),
            onTeachButton: (rem, btn) => this._openQuickTeach(rem, btn),
            onDuplicate: (rem) => this._duplicateRemote(rem),
            onDelete: (rem) => this._deleteRemote(rem),
            onCopyYaml: (rem) => this._openYamlDialog(rem),
          },
        };
        gallery.append(card);
      }
      this._remotesBody.append(gallery);
    }
  }

  // -------------------------------------------------------------------------
  // IR Learn / Test helpers
  // -------------------------------------------------------------------------

  _clearLearnTimer() {
    if (this._learnTimer) {
      clearInterval(this._learnTimer);
      this._learnTimer = null;
    }
  }

  _cancelActiveLearn(bridgeId) {
    this._clearLearnTimer();
    if (this._hass) {
      this._hass.callWS({ type: 'rf_dashboard/ir/learn_cancel', bridge_id: bridgeId || null }).catch(() => {});
    }
  }

  async _runLearn(bridgeId, { onTick, remoteDevice, remoteCommand, timeout = 30 } = {}) {
    this._clearLearnTimer();
    this._learnCountdown = timeout;
    onTick?.(this._learnCountdown);
    this._learnTimer = setInterval(() => {
      this._learnCountdown = Math.max(0, this._learnCountdown - 1);
      onTick?.(this._learnCountdown);
    }, 1000);

    try {
      const res = await this._hass.callWS({
        type: 'rf_dashboard/ir/learn',
        bridge_id: bridgeId || null,
        timeout,
        remote_device: remoteDevice || null,
        remote_command: remoteCommand || null,
      });
      return res?.signal || null;
    } finally {
      this._clearLearnTimer();
    }
  }

  // -------------------------------------------------------------------------
  // 3-Step Guided Wizard
  // -------------------------------------------------------------------------

  _buildDraftFromPreset(presetId, bridgeId) {
    const preset = this._presets.find((p) => p.id === presetId) || this._presets[0] || {
      id: 'blank', name: 'New Remote', category: 'custom', icon: 'mdi:remote',
      accent: '#E87B35', chassis: 'handset', columns: 2,
      buttons: [{ id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 }],
    };
    const bridge = this._bridgeById(bridgeId || this._defaultBridgeId());
    return {
      name: preset.id === 'blank' ? '' : preset.name,
      area: bridge?.area || '',
      category: preset.category || 'custom',
      icon: preset.icon || 'mdi:remote',
      accent: preset.accent || '#E87B35',
      chassis: preset.chassis || 'handset',
      columns: preset.columns || 2,
      bridge_id: bridge?.bridge_id || '',
      deployed: true,
      expose_entities: false,
      show_bridge_sensors: true,
      buttons: deepClone(preset.buttons || []).map((b) => ({ ...b, signal: b.signal || null })),
    };
  }

  _openWizard({ presetId = 'dreo_oil_heater', bridgeId = null, existing = null, startStep = 1 } = {}) {
    const draft = existing
      ? deepClone(existing)
      : this._buildDraftFromPreset(presetId, bridgeId || this._defaultBridgeId());
    const firstBtn = (draft.buttons || []).find((b) => b.kind !== 'divider');
    this._wizard = {
      step: startStep,
      presetId: existing ? null : presetId,
      draft,
      selectedButtonId: firstBtn?.id || null,
      listening: false,
      countdown: 0,
      testing: false,
      testStatus: '',
      error: '',
      autoAdvance: false,
      showPaste: false,
      saving: false,
    };
    this._renderWizard();
    if (!this._wizardDlg.open) this._wizardDlg.showModal();
  }

  _renderWizard() {
    const wiz = this._wizard;
    if (!wiz || !this._ui) return;
    const { h, clear, icon, toast } = this._ui;
    const dlg = this._wizardDlg;
    clear(dlg);

    const bridge = this._bridgeById(wiz.draft.bridge_id) || this._bridges[0] || null;
    const realButtons = (wiz.draft.buttons || []).filter((b) => b.kind !== 'divider');
    const learnedCount = realButtons.filter((b) => Boolean(b.signal)).length;

    // Header
    const head = h('div', { class: 'ir-dlg-head' },
      h('div', { class: 'ir-dlg-head-l' },
        icon('mdi:magic-staff'),
        h('h2', { class: 'ir-dlg-title', text: wiz.draft.id ? `Teach ${wiz.draft.name}` : 'Add IR remote' }),
      ),
      h('div', { class: 'ir-dlg-head-r' },
        h('button', {
          class: 'ui-btn ui-btn-quiet',
          type: 'button',
          on: {
            click: () => {
              this._cancelActiveLearn(wiz.draft.bridge_id);
              const carry = deepClone(wiz.draft);
              dlg.close();
              this._openManual(carry);
            },
          },
        }, icon('mdi:tune-vertical'), 'Switch to manual'),
        h('button', {
          class: 'ir-close-btn',
          type: 'button',
          attrs: { 'aria-label': 'Close' },
          on: { click: () => dlg.close() },
        }, icon('mdi:close')),
      ),
    );

    // 3-step bar
    const stepLabels = ['Choose device', 'Teach & test', 'Deploy'];
    const stepsBar = h('div', { class: 'ir-steps' });
    stepLabels.forEach((lbl, i) => {
      const n = i + 1;
      const st = n === wiz.step ? 'active' : n < wiz.step ? 'done' : 'pending';
      stepsBar.append(
        h('div', { class: 'ir-step', dataset: { state: st } },
          h('span', { class: 'ir-step-num', text: st === 'done' ? '✓' : String(n) }),
          h('span', { text: lbl }),
        ),
      );
      if (i < stepLabels.length - 1) stepsBar.append(h('span', { class: 'ir-step-line' }));
    });

    const body = h('div', { class: 'ir-dlg-body' });
    if (wiz.error) {
      body.append(h('div', { class: 'ir-error-banner', text: wiz.error }));
    }

    // --- STEP 1: Choose Bridge, Template & Name ---
    if (wiz.step === 1) {
      // Bridge picker
      const bridgeField = h('div', { class: 'ir-field full' },
        h('label', { class: 'ir-label', text: 'IR bridge' }),
      );
      if (this._bridges.length === 0) {
        bridgeField.append(h('div', { class: 'ir-error-banner', text: 'No IR bridges found. You can still design a remote and assign a bridge later.' }));
      } else {
        const sel = h('select', {
          class: 'ir-select',
          on: {
            change: (ev) => {
              wiz.draft.bridge_id = ev.target.value;
              const picked = this._bridgeById(wiz.draft.bridge_id);
              if (picked?.area && !wiz.draft.area) wiz.draft.area = picked.area;
              this._renderWizard();
            },
          },
        });
        for (const b of this._bridges) {
          const opt = h('option', {
            value: b.bridge_id,
            text: `${b.name}${b.model ? ` (${b.model})` : ''}${b.online ? '' : ' — Offline'}`,
          });
          if (b.bridge_id === wiz.draft.bridge_id) opt.selected = true;
          sel.append(opt);
        }
        bridgeField.append(sel);
      }

      // Starter templates
      const presetWrap = h('div', { class: 'ir-field full' },
        h('label', { class: 'ir-label', text: 'Starter template' }),
      );
      const pGrid = h('div', { class: 'ir-preset-grid' });
      for (const preset of this._presets) {
        const btnCount = (preset.buttons || []).filter((b) => b.kind !== 'divider').length;
        const selected = wiz.presetId === preset.id;
        pGrid.append(h('button', {
          type: 'button',
          class: 'ir-preset-btn',
          dataset: { selected: String(selected) },
          on: {
            click: () => {
              const keepBridge = wiz.draft.bridge_id;
              const keepArea = wiz.draft.area;
              wiz.presetId = preset.id;
              wiz.draft = this._buildDraftFromPreset(preset.id, keepBridge);
              if (keepArea) wiz.draft.area = keepArea;
              wiz.selectedButtonId = (wiz.draft.buttons.find((b) => b.kind !== 'divider') || {}).id || null;
              this._renderWizard();
            },
          },
        },
          h('div', { class: 'ir-preset-top' },
            h('span', {
              class: 'ir-preset-ic',
              style: { color: preset.accent, background: `color-mix(in srgb, ${preset.accent} 16%, transparent)` },
            }, icon(preset.icon || 'mdi:remote')),
            h('span', { class: 'ir-preset-cnt', text: `${btnCount} key${btnCount === 1 ? '' : 's'}` }),
          ),
          h('div', { class: 'ir-preset-name', text: preset.name }),
          h('div', { class: 'ir-preset-desc', text: preset.description }),
        ));
      }
      presetWrap.append(pGrid);

      // Name, Room, Accent & Chassis
      const nameInput = h('input', {
        class: 'ir-input',
        type: 'text',
        value: wiz.draft.name || '',
        placeholder: 'e.g. Dreo Oil Heater',
        on: {
          input: (ev) => { wiz.draft.name = ev.target.value; wiz.error = ''; },
        },
      });
      const areaInput = h('input', {
        class: 'ir-input',
        type: 'text',
        value: wiz.draft.area || '',
        placeholder: 'e.g. Living Room',
        on: { input: (ev) => { wiz.draft.area = ev.target.value; } },
      });

      const swatches = h('div', { class: 'ir-swatches' });
      for (const sw of this._accents) {
        swatches.append(h('button', {
          type: 'button',
          class: 'ir-swatch',
          title: sw.label,
          style: { background: sw.color },
          dataset: { selected: String(wiz.draft.accent === sw.color) },
          on: {
            click: () => { wiz.draft.accent = sw.color; this._renderWizard(); },
          },
        }));
      }

      const chassisSel = h('select', {
        class: 'ir-select',
        on: { change: (ev) => { wiz.draft.chassis = ev.target.value; } },
      },
        ...[
          ['handset', 'Handset (physical candybar remote)'],
          ['compact', 'Compact pad'],
          ['grid', 'Clean button grid'],
        ].map(([val, txt]) => {
          const o = h('option', { value: val, text: txt });
          if (wiz.draft.chassis === val) o.selected = true;
          return o;
        }),
      );

      body.append(
        bridgeField,
        presetWrap,
        h('div', { class: 'ir-field-grid' },
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Remote name' }), nameInput),
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Room' }), areaInput),
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Accent color' }), swatches),
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Remote style' }), chassisSel),
        ),
      );
    }

    // --- STEP 2: Teach & Test Buttons ---
    if (wiz.step === 2) {
      let activeIdx = realButtons.findIndex((b) => b.id === wiz.selectedButtonId);
      if (activeIdx < 0 && realButtons.length > 0) {
        activeIdx = 0;
        wiz.selectedButtonId = realButtons[0].id;
      }
      const activeBtn = realButtons[activeIdx] || null;

      // Left: Live clickable handset preview
      const previewCard = document.createElement('ir-remote-card');
      previewCard.setAttribute('embedded', 'plain');
      previewCard.data = {
        hass: this._hass,
        remote: wiz.draft,
        bridge,
        mode: 'wizard',
        selectedButtonId: wiz.selectedButtonId,
        callbacks: {
          onSelectButton: (btnId) => {
            if (wiz.listening) this._cancelActiveLearn(wiz.draft.bridge_id);
            wiz.listening = false;
            wiz.selectedButtonId = btnId;
            wiz.testStatus = '';
            wiz.error = '';
            wiz.showPaste = false;
            this._renderWizard();
          },
        },
      };

      const leftCol = h('div', { style: { display: 'flex', 'flex-direction': 'column', gap: '10px' } },
        previewCard,
        h('div', { class: 'ui-meta', style: { 'text-align': 'center' }, text: `${learnedCount} of ${realButtons.length} buttons learned — tap any key on the remote to jump to it` }),
      );

      // Right: Focused Teach & Test Station
      const station = h('div', { class: 'ir-teach-station' });

      if (!activeBtn) {
        station.append(h('p', { class: 'ui-empty', text: 'Add a button to start teaching.' }));
      } else {
        station.append(
          h('div', { class: 'ir-station-head' },
            h('div', { class: 'ir-station-btn-id' },
              h('span', { class: 'ir-station-ic' }, icon(activeBtn.icon || 'mdi:gesture-tap-button')),
              h('div', {},
                h('div', { class: 'ir-station-title', text: activeBtn.label }),
                h('div', { class: 'ir-station-sub', text: activeBtn.sublabel ? `${activeBtn.sublabel} — Button ${activeIdx + 1} of ${realButtons.length}` : `Button ${activeIdx + 1} of ${realButtons.length}` }),
              ),
            ),
            h('div', { class: 'ir-row-actions' },
              h('button', {
                class: 'ir-mini-btn icon-only',
                type: 'button',
                title: 'Previous button',
                disabled: activeIdx <= 0 || wiz.listening,
                on: {
                  click: () => {
                    wiz.selectedButtonId = realButtons[activeIdx - 1].id;
                    wiz.testStatus = '';
                    wiz.error = '';
                    this._renderWizard();
                  },
                },
              }, icon('mdi:chevron-left')),
              h('button', {
                class: 'ir-mini-btn icon-only',
                type: 'button',
                title: 'Next button',
                disabled: activeIdx >= realButtons.length - 1 || wiz.listening,
                on: {
                  click: () => {
                    wiz.selectedButtonId = realButtons[activeIdx + 1].id;
                    wiz.testStatus = '';
                    wiz.error = '';
                    this._renderWizard();
                  },
                },
              }, icon('mdi:chevron-right')),
            ),
          ),
        );

        const startLearnForActive = async () => {
          if (!bridge || !bridge.online) {
            wiz.error = 'Select an online IR bridge before learning.';
            this._renderWizard();
            return;
          }
          wiz.listening = true;
          wiz.error = '';
          wiz.testStatus = '';
          this._renderWizard();
          try {
            const sig = await this._runLearn(bridge.bridge_id, {
              remoteDevice: wiz.draft.name || 'ir_remote',
              remoteCommand: activeBtn.id,
              onTick: (sec) => {
                wiz.countdown = sec;
                const timerEl = dlg.querySelector('[data-role="wiz-timer"]');
                if (timerEl) timerEl.textContent = `Listening… ${sec}s left`;
              },
            });
            wiz.listening = false;
            if (sig) {
              activeBtn.signal = sig;
              toast(this, `Captured ${activeBtn.label}`);
              if (wiz.autoAdvance && activeIdx < realButtons.length - 1) {
                wiz.selectedButtonId = realButtons[activeIdx + 1].id;
              }
            }
          } catch (err) {
            wiz.listening = false;
            if (err?.code !== 'cancelled') {
              wiz.error = err?.message || 'Did not receive an IR signal. Try aiming closer to the bridge.';
            }
          }
          this._renderWizard();
        };

        const testActiveButton = async () => {
          if (!activeBtn.signal || !bridge) return;
          wiz.testing = true;
          wiz.error = '';
          wiz.testStatus = `Sending ${activeBtn.label}…`;
          this._renderWizard();
          try {
            await this._hass.callWS({
              type: 'rf_dashboard/ir/send',
              bridge_id: bridge.bridge_id,
              signal: activeBtn.signal,
              repeats: activeBtn.repeats || 1,
            });
            wiz.testStatus = `Sent ${activeBtn.label} via ${bridge.name} — did your device respond?`;
          } catch (err) {
            wiz.error = err?.message || 'Could not send test signal.';
            wiz.testStatus = '';
          }
          wiz.testing = false;
          this._renderWizard();
        };

        if (wiz.listening) {
          station.append(
            h('div', { class: 'ir-listen-box' },
              h('div', { class: 'ir-listen-ring' }, icon('mdi:access-point-network')),
              h('div', { style: { 'font-weight': '600', 'font-size': '15px' }, text: `Point your remote at ${bridge?.name || 'your IR bridge'} and press ${activeBtn.label}` }),
              h('div', { class: 'ir-listen-timer', dataset: { role: 'wiz-timer' }, text: `Listening… ${wiz.countdown || 30}s left` }),
              h('button', {
                class: 'ui-btn',
                type: 'button',
                on: {
                  click: () => {
                    this._cancelActiveLearn(bridge?.bridge_id);
                    wiz.listening = false;
                    this._renderWizard();
                  },
                },
              }, 'Cancel'),
            ),
          );
        } else if (activeBtn.signal) {
          station.append(
            h('div', { class: 'ir-captured-box' },
              h('div', { class: 'ir-captured-row' },
                h('strong', { style: { display: 'inline-flex', 'align-items': 'center', gap: '6px', color: 'var(--c-ok)' } },
                  icon('mdi:check-circle'), `Learned (${signalSummary(activeBtn.signal)})`),
                h('button', {
                  class: 'ir-mini-btn',
                  type: 'button',
                  on: { click: startLearnForActive },
                }, icon('mdi:refresh'), 'Re-learn'),
              ),
              wiz.testStatus
                ? h('div', { class: 'ui-sub', style: { color: 'var(--c-ink)' }, text: wiz.testStatus })
                : h('div', { class: 'ui-sub', text: 'Tap Test on device to make sure your appliance responds, then continue.' }),
              h('div', { class: 'ir-row-actions' },
                h('button', {
                  class: 'ui-btn ui-btn-transmit',
                  type: 'button',
                  disabled: wiz.testing || !bridge?.online,
                  on: { click: testActiveButton },
                }, icon('mdi:send'), wiz.testing ? 'Sending…' : 'Test on device'),
                activeIdx < realButtons.length - 1
                  ? h('button', {
                      class: 'ui-btn ui-btn-primary',
                      type: 'button',
                      on: {
                        click: () => {
                          wiz.selectedButtonId = realButtons[activeIdx + 1].id;
                          wiz.testStatus = '';
                          wiz.error = '';
                          this._renderWizard();
                        },
                      },
                    }, `Next: ${realButtons[activeIdx + 1].label}`, icon('mdi:arrow-right'))
                  : h('button', {
                      class: 'ui-btn ui-btn-primary',
                      type: 'button',
                      on: { click: () => { wiz.step = 3; this._renderWizard(); } },
                    }, 'Review & deploy', icon('mdi:arrow-right')),
              ),
            ),
          );
        } else {
          station.append(
            h('div', { class: 'ir-listen-box' },
              h('p', {
                class: 'ui-sub',
                text: `Press Listen, then aim your physical remote at ${bridge?.name || 'your IR bridge'} and tap ${activeBtn.label}.`,
              }),
              h('div', { class: 'ir-row-actions', style: { 'justify-content': 'center' } },
                h('button', {
                  class: 'ui-btn ui-btn-primary',
                  type: 'button',
                  disabled: !bridge?.online,
                  on: { click: startLearnForActive },
                }, icon('mdi:access-point-network'), 'Listen for IR signal'),
                activeIdx < realButtons.length - 1
                  ? h('button', {
                      class: 'ui-btn',
                      type: 'button',
                      on: {
                        click: () => {
                          wiz.selectedButtonId = realButtons[activeIdx + 1].id;
                          this._renderWizard();
                        },
                      },
                    }, 'Skip for now')
                  : null,
              ),
            ),
          );
        }

        // Paste raw code disclosure
        if (wiz.showPaste) {
          const ta = h('textarea', {
            class: 'ir-textarea',
            rows: 2,
            placeholder: 'Paste Tuya/SmartIR base64, Pronto hex (0000 ...), or raw timings [9000, -4500, ...]',
            value: serializeSignalForInput(activeBtn.signal),
          });
          station.append(
            h('div', { class: 'ir-code-drawer' },
              ta,
              h('div', { class: 'ir-row-actions' },
                h('button', {
                  class: 'ir-mini-btn active',
                  type: 'button',
                  on: {
                    click: () => {
                      const sig = parseManualCodeInput(ta.value, activeBtn.signal);
                      if (!sig) {
                        wiz.error = 'Paste a valid IR code, Pronto hex, or JSON timings array.';
                      } else {
                        activeBtn.signal = sig;
                        wiz.showPaste = false;
                        wiz.error = '';
                      }
                      this._renderWizard();
                    },
                  },
                }, 'Apply code'),
                h('button', {
                  class: 'ir-mini-btn',
                  type: 'button',
                  on: { click: () => { wiz.showPaste = false; this._renderWizard(); } },
                }, 'Cancel'),
              ),
            ),
          );
        }

        // Bottom helpers: Auto-advance, Paste code, Add button
        const autoSwitch = h('input', {
          type: 'checkbox',
          class: 'ui-switch',
          checked: wiz.autoAdvance,
          attrs: { role: 'switch', 'aria-label': 'Auto-advance after capture' },
          on: { change: (ev) => { wiz.autoAdvance = ev.target.checked; } },
        });
        station.append(
          h('div', { class: 'ir-toggle-row' },
            h('span', { class: 'ui-sub', text: 'Auto-advance to next button after capture' }),
            autoSwitch,
          ),
          h('div', { class: 'ir-row-actions', style: { 'justify-content': 'space-between' } },
            h('div', { class: 'ir-row-actions' },
              h('button', {
                class: 'ir-mini-btn',
                type: 'button',
                on: {
                  click: () => {
                    const nb = {
                      id: newBtnId(),
                      kind: 'button',
                      label: `Button ${realButtons.length + 1}`,
                      sublabel: '',
                      icon: 'mdi:gesture-tap-button',
                      span: 1,
                      tone: 'default',
                      repeats: 1,
                      signal: null,
                    };
                    wiz.draft.buttons.push(nb);
                    wiz.selectedButtonId = nb.id;
                    this._renderWizard();
                  },
                },
              }, icon('mdi:plus'), 'Add button'),
              h('button', {
                class: 'ir-mini-btn',
                type: 'button',
                on: { click: () => { wiz.showPaste = !wiz.showPaste; this._renderWizard(); } },
              }, icon('mdi:code-tags'), 'Paste code'),
            ),
            realButtons.length > 1
              ? h('button', {
                  class: 'ir-mini-btn danger',
                  type: 'button',
                  on: {
                    click: () => {
                      wiz.draft.buttons = wiz.draft.buttons.filter((b) => b.id !== activeBtn.id);
                      const remaining = wiz.draft.buttons.filter((b) => b.kind !== 'divider');
                      wiz.selectedButtonId = remaining[Math.max(0, activeIdx - 1)]?.id || null;
                      this._renderWizard();
                    },
                  },
                }, icon('mdi:delete-outline'), 'Remove')
              : null,
          ),
        );
      }

      body.append(h('div', { class: 'ir-teach-layout' }, leftCol, station));
    }

    // --- STEP 3: Review & Deploy ---
    if (wiz.step === 3) {
      const livePreview = document.createElement('ir-remote-card');
      livePreview.data = {
        hass: this._hass,
        remote: wiz.draft,
        bridge,
        mode: 'preview',
      };

      const sensorToggle = h('input', {
        type: 'checkbox',
        class: 'ui-switch',
        checked: wiz.draft.show_bridge_sensors !== false,
        attrs: { role: 'switch' },
        on: {
          change: (ev) => {
            wiz.draft.show_bridge_sensors = ev.target.checked;
            this._renderWizard();
          },
        },
      });
      const entityToggle = h('input', {
        type: 'checkbox',
        class: 'ui-switch',
        checked: Boolean(wiz.draft.expose_entities),
        attrs: { role: 'switch' },
        on: {
          change: (ev) => { wiz.draft.expose_entities = ev.target.checked; },
        },
      });

      const summary = h('div', { class: 'ir-review-card' },
        h('div', { style: { 'font-size': '16px', 'font-weight': '600' }, text: 'Ready to deploy' }),
        h('p', {
          class: 'ui-sub',
          text: 'Try tapping any learned button on the live preview to double-check your device responds before deploying to the IR tab.',
        }),
        h('div', { class: 'ir-pills' },
          h('span', { class: 'ir-pill' }, icon('mdi:access-point'), bridge?.name || 'No bridge'),
          h('span', { class: 'ir-pill' }, icon('mdi:check-circle-outline'), `${learnedCount} of ${realButtons.length} buttons learned`),
          wiz.draft.area ? h('span', { class: 'ir-pill' }, icon('mdi:home-outline'), wiz.draft.area) : null,
        ),
        learnedCount < realButtons.length
          ? h('p', {
              class: 'ui-meta',
              text: `${realButtons.length - learnedCount} unlearned button${realButtons.length - learnedCount === 1 ? '' : 's'} will show a quick Teach shortcut on the card so you can finish them anytime.`,
            })
          : null,
        h('div', { class: 'ir-toggle-row' },
          h('div', {},
            h('div', { style: { 'font-weight': '500' }, text: 'Show room temperature & humidity' }),
            h('div', { class: 'ui-meta', text: 'Displays companion sensors from your IR bridge in the card header.' }),
          ),
          sensorToggle,
        ),
        h('div', { class: 'ir-toggle-row' },
          h('div', {},
            h('div', { style: { 'font-weight': '500' }, text: 'Create Home Assistant button entities' }),
            h('div', { class: 'ui-meta', text: 'Optional. The rf_dashboard.send_ir action always works in automations even with this off.' }),
          ),
          entityToggle,
        ),
      );

      body.append(h('div', { class: 'ir-review-layout' }, livePreview, summary));
    }

    // Footer
    const saveWizard = async (deploy) => {
      if (!wiz.draft.name?.trim()) {
        wiz.step = 1;
        wiz.error = 'Give your remote a name first.';
        this._renderWizard();
        return;
      }
      wiz.saving = true;
      wiz.error = '';
      this._renderWizard();
      try {
        const payload = { ...wiz.draft, deployed: deploy };
        await this._hass.callWS({ type: 'rf_dashboard/ir/remote/save', remote: payload });
        dlg.close();
        toast(this, deploy ? `Deployed ${wiz.draft.name} to the IR tab` : `Saved ${wiz.draft.name} as draft`);
        await this._refresh();
      } catch (err) {
        wiz.saving = false;
        wiz.error = err?.message || 'Could not save remote.';
        this._renderWizard();
      }
    };

    const foot = h('div', { class: 'ir-dlg-foot' },
      wiz.step > 1
        ? h('button', {
            class: 'ui-btn',
            type: 'button',
            disabled: wiz.listening || wiz.saving,
            on: { click: () => { wiz.step -= 1; wiz.error = ''; this._renderWizard(); } },
          }, icon('mdi:arrow-left'), 'Back')
        : h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Cancel'),
      h('div', { class: 'ir-dlg-foot-r' },
        wiz.step === 1
          ? h('button', {
              class: 'ui-btn ui-btn-primary',
              type: 'button',
              on: {
                click: () => {
                  if (!wiz.draft.name?.trim()) {
                    wiz.error = 'Enter a name for this remote.';
                    this._renderWizard();
                    return;
                  }
                  wiz.step = 2;
                  wiz.error = '';
                  this._renderWizard();
                },
              },
            }, 'Next: Teach buttons', icon('mdi:arrow-right'))
          : wiz.step === 2
            ? [
                h('button', {
                  class: 'ui-btn',
                  type: 'button',
                  disabled: wiz.listening || wiz.saving,
                  on: { click: () => saveWizard(false) },
                }, 'Save draft'),
                h('button', {
                  class: 'ui-btn ui-btn-primary',
                  type: 'button',
                  disabled: wiz.listening,
                  on: { click: () => { wiz.step = 3; wiz.error = ''; this._renderWizard(); } },
                }, 'Review & deploy', icon('mdi:arrow-right')),
              ]
            : [
                h('button', {
                  class: 'ui-btn',
                  type: 'button',
                  disabled: wiz.saving,
                  on: { click: () => saveWizard(false) },
                }, 'Save draft'),
                h('button', {
                  class: 'ui-btn ui-btn-primary',
                  type: 'button',
                  disabled: wiz.saving,
                  on: { click: () => saveWizard(true) },
                }, icon('mdi:rocket-launch-outline'), wiz.saving ? 'Deploying…' : 'Deploy to IR tab'),
              ],
      ),
    );

    dlg.append(head, stepsBar, body, foot);
  }

  // -------------------------------------------------------------------------
  // Dedicated Manual Builder Workbench
  // -------------------------------------------------------------------------

  _openManual(existing = null) {
    const draft = existing
      ? deepClone(existing)
      : this._buildDraftFromPreset('dreo_oil_heater', this._defaultBridgeId());
    if (!existing) draft.name = draft.name || 'New IR Remote';
    this._manual = {
      draft,
      isEdit: Boolean(existing?.id),
      learningBtnId: null,
      expandedCodeBtnId: null,
      iconPickerBtnId: null,
      showJson: false,
      error: '',
      saving: false,
    };
    this._renderManual();
    if (!this._manualDlg.open) this._manualDlg.showModal();
  }

  _renderManual() {
    const man = this._manual;
    if (!man || !this._ui) return;
    const { h, clear, icon, toast } = this._ui;
    const dlg = this._manualDlg;
    clear(dlg);

    const bridge = this._bridgeById(man.draft.bridge_id) || this._bridges[0] || null;
    const cols = man.draft.columns >= 3 ? 3 : 2;

    const head = h('div', { class: 'ir-dlg-head' },
      h('div', { class: 'ir-dlg-head-l' },
        icon('mdi:tune-vertical'),
        h('h2', { class: 'ir-dlg-title', text: man.isEdit ? `Edit ${man.draft.name}` : 'Manual remote builder' }),
      ),
      h('div', { class: 'ir-dlg-head-r' },
        h('button', {
          class: 'ui-btn ui-btn-quiet',
          type: 'button',
          on: {
            click: () => {
              this._cancelActiveLearn(man.draft.bridge_id);
              const carry = deepClone(man.draft);
              dlg.close();
              this._openWizard({ existing: carry, startStep: 2 });
            },
          },
        }, icon('mdi:magic-staff'), 'Open in wizard'),
        h('button', {
          class: 'ir-close-btn',
          type: 'button',
          attrs: { 'aria-label': 'Close' },
          on: { click: () => dlg.close() },
        }, icon('mdi:close')),
      ),
    );

    const body = h('div', { class: 'ir-dlg-body' });
    if (man.error) {
      body.append(h('div', { class: 'ir-error-banner', text: man.error }));
    }

    // Left: Live interactive preview + settings
    const preview = document.createElement('ir-remote-card');
    preview.data = {
      hass: this._hass,
      remote: man.draft,
      bridge,
      mode: 'preview',
    };

    const bridgeSel = h('select', {
      class: 'ir-select',
      on: {
        change: (ev) => { man.draft.bridge_id = ev.target.value; this._renderManual(); },
      },
    });
    if (!this._bridges.length) {
      bridgeSel.append(h('option', { value: '', text: 'No IR bridge available' }));
    } else {
      for (const b of this._bridges) {
        const o = h('option', { value: b.bridge_id, text: `${b.name}${b.online ? '' : ' (Offline)'}` });
        if (b.bridge_id === man.draft.bridge_id) o.selected = true;
        bridgeSel.append(o);
      }
    }

    const presetLoader = h('select', {
      class: 'ir-select',
      on: {
        change: (ev) => {
          const pid = ev.target.value;
          if (!pid) return;
          const loaded = this._buildDraftFromPreset(pid, man.draft.bridge_id);
          man.draft.buttons = loaded.buttons;
          man.draft.columns = loaded.columns;
          man.draft.chassis = loaded.chassis;
          man.draft.icon = loaded.icon;
          man.draft.accent = loaded.accent;
          if (!man.isEdit) man.draft.name = loaded.name;
          this._renderManual();
        },
      },
    },
      h('option', { value: '', text: 'Load buttons from template…' }),
      ...this._presets.map((p) => h('option', { value: p.id, text: p.name })),
    );

    const swatches = h('div', { class: 'ir-swatches' });
    for (const sw of this._accents) {
      swatches.append(h('button', {
        type: 'button',
        class: 'ir-swatch',
        title: sw.label,
        style: { background: sw.color },
        dataset: { selected: String(man.draft.accent === sw.color) },
        on: { click: () => { man.draft.accent = sw.color; this._renderManual(); } },
      }));
    }

    const settingsBox = h('div', { class: 'ir-manual-settings' },
      h('div', { class: 'ir-field' },
        h('label', { class: 'ir-label', text: 'Remote name' }),
        h('input', {
          class: 'ir-input',
          type: 'text',
          value: man.draft.name || '',
          on: {
            input: (ev) => {
              man.draft.name = ev.target.value;
              preview.data = { hass: this._hass, remote: man.draft, bridge, mode: 'preview' };
            },
          },
        }),
      ),
      h('div', { class: 'ir-field-grid' },
        h('div', { class: 'ir-field' },
          h('label', { class: 'ir-label', text: 'Room' }),
          h('input', {
            class: 'ir-input',
            type: 'text',
            value: man.draft.area || '',
            on: {
              input: (ev) => {
                man.draft.area = ev.target.value;
                preview.data = { hass: this._hass, remote: man.draft, bridge, mode: 'preview' };
              },
            },
          }),
        ),
        h('div', { class: 'ir-field' },
          h('label', { class: 'ir-label', text: 'Columns' }),
          h('select', {
            class: 'ir-select',
            on: { change: (ev) => { man.draft.columns = Number(ev.target.value); this._renderManual(); } },
          },
            ...[2, 3].map((c) => {
              const o = h('option', { value: String(c), text: `${c} columns` });
              if (cols === c) o.selected = true;
              return o;
            }),
          ),
        ),
      ),
      h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'IR bridge' }), bridgeSel),
      h('div', { class: 'ir-field' },
        h('label', { class: 'ir-label', text: 'Remote style' }),
        h('select', {
          class: 'ir-select',
          on: { change: (ev) => { man.draft.chassis = ev.target.value; this._renderManual(); } },
        },
          ...[['handset', 'Handset'], ['compact', 'Compact pad'], ['grid', 'Button grid']].map(([v, l]) => {
            const o = h('option', { value: v, text: l });
            if ((man.draft.chassis || 'handset') === v) o.selected = true;
            return o;
          }),
        ),
      ),
      h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Accent' }), swatches),
      !man.isEdit ? h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Template' }), presetLoader) : null,
      h('div', { class: 'ir-toggle-row' },
        h('span', { class: 'ui-meta', text: 'Show bridge temp & humidity' }),
        h('input', {
          type: 'checkbox',
          class: 'ui-switch',
          checked: man.draft.show_bridge_sensors !== false,
          attrs: { role: 'switch' },
          on: { change: (ev) => { man.draft.show_bridge_sensors = ev.target.checked; this._renderManual(); } },
        }),
      ),
      h('div', { class: 'ir-toggle-row' },
        h('span', { class: 'ui-meta', text: 'Create HA button entities' }),
        h('input', {
          type: 'checkbox',
          class: 'ui-switch',
          checked: Boolean(man.draft.expose_entities),
          attrs: { role: 'switch' },
          on: { change: (ev) => { man.draft.expose_entities = ev.target.checked; } },
        }),
      ),
    );

    const leftCol = h('div', { class: 'ir-manual-left' }, preview, settingsBox);

    // Right: Buttons workbench
    const rightCol = h('div', { class: 'ir-manual-right' });
    const listHead = h('div', { class: 'ir-row-actions', style: { 'justify-content': 'space-between' } },
      h('strong', { style: { 'font-size': '14.5px' }, text: `Buttons (${(man.draft.buttons || []).filter((b) => b.kind !== 'divider').length})` }),
      h('div', { class: 'ir-row-actions' },
        h('button', {
          class: 'ir-mini-btn active',
          type: 'button',
          on: {
            click: () => {
              man.draft.buttons.push({
                id: newBtnId(),
                kind: 'button',
                label: 'New button',
                sublabel: '',
                icon: 'mdi:gesture-tap-button',
                span: 1,
                tone: 'default',
                repeats: 1,
                signal: null,
              });
              this._renderManual();
            },
          },
        }, icon('mdi:plus'), 'Add button'),
        h('button', {
          class: 'ir-mini-btn',
          type: 'button',
          on: {
            click: () => {
              man.draft.buttons.push({
                id: newBtnId(),
                kind: 'divider',
                label: 'Section',
                span: 3,
              });
              this._renderManual();
            },
          },
        }, icon('mdi:minus'), 'Divider'),
        h('button', {
          class: `ir-mini-btn${man.showJson ? ' active' : ''}`,
          type: 'button',
          on: { click: () => { man.showJson = !man.showJson; this._renderManual(); } },
        }, icon('mdi:code-json'), 'JSON'),
      ),
    );
    rightCol.append(listHead);

    // Optional JSON Import / Export drawer
    if (man.showJson) {
      const jsonTa = h('textarea', {
        class: 'ir-textarea',
        rows: 7,
        value: JSON.stringify(man.draft, null, 2),
      });
      rightCol.append(
        h('div', { class: 'ir-code-drawer' },
          h('div', { class: 'ui-meta', text: 'Export or paste a full remote JSON definition (including learned codes or SmartIR arrays).' }),
          jsonTa,
          h('div', { class: 'ir-row-actions' },
            h('button', {
              class: 'ir-mini-btn active',
              type: 'button',
              on: {
                click: () => {
                  try {
                    const parsed = JSON.parse(jsonTa.value);
                    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.buttons)) {
                      throw new Error('JSON must include a buttons array.');
                    }
                    man.draft = { ...man.draft, ...parsed, id: man.draft.id || parsed.id };
                    man.showJson = false;
                    man.error = '';
                    this._renderManual();
                  } catch (err) {
                    man.error = `Invalid JSON: ${err.message}`;
                    this._renderManual();
                  }
                },
              },
            }, 'Apply JSON'),
            h('button', {
              class: 'ir-mini-btn',
              type: 'button',
              on: {
                click: async () => {
                  const ok = await copyTextSafe(jsonTa.value);
                  toast(this, ok ? 'Copied remote JSON' : 'Select and copy the JSON above');
                },
              },
            }, icon('mdi:content-copy'), 'Copy'),
          ),
        ),
      );
    }

    const list = h('div', { class: 'ir-btn-list' });
    (man.draft.buttons || []).forEach((btn, idx) => {
      const isLearning = man.learningBtnId === btn.id;
      const moveRow = (dir) => {
        const target = idx + dir;
        if (target < 0 || target >= man.draft.buttons.length) return;
        const arr = man.draft.buttons;
        [arr[idx], arr[target]] = [arr[target], arr[idx]];
        this._renderManual();
      };

      if (btn.kind === 'divider') {
        list.append(
          h('div', { class: 'ir-btn-row' },
            h('div', { class: 'ir-btn-row-main' },
              h('div', { class: 'ir-order-col' },
                h('button', { class: 'ir-mini-btn tiny', type: 'button', disabled: idx === 0, on: { click: () => moveRow(-1) } }, icon('mdi:chevron-up')),
                h('button', { class: 'ir-mini-btn tiny', type: 'button', disabled: idx === man.draft.buttons.length - 1, on: { click: () => moveRow(1) } }, icon('mdi:chevron-down')),
              ),
              h('span', { class: 'ui-meta', text: 'Divider' }),
              h('input', {
                class: 'ir-inline-input',
                type: 'text',
                value: btn.label || '',
                on: {
                  input: (ev) => {
                    btn.label = ev.target.value;
                    preview.data = { hass: this._hass, remote: man.draft, bridge, mode: 'preview' };
                  },
                },
              }),
              h('button', {
                class: 'ir-mini-btn icon-only danger',
                type: 'button',
                title: 'Delete divider',
                on: {
                  click: () => { man.draft.buttons.splice(idx, 1); this._renderManual(); },
                },
              }, icon('mdi:delete-outline')),
            ),
          ),
        );
        return;
      }

      const row = h('div', { class: 'ir-btn-row', dataset: { learning: String(isLearning) } });
      const learned = Boolean(btn.signal);
      const isFull = (btn.span || 1) >= cols;

      const mainLine = h('div', { class: 'ir-btn-row-main' },
        h('div', { class: 'ir-order-col' },
          h('button', { class: 'ir-mini-btn tiny', type: 'button', disabled: idx === 0, on: { click: () => moveRow(-1) } }, icon('mdi:chevron-up')),
          h('button', { class: 'ir-mini-btn tiny', type: 'button', disabled: idx === man.draft.buttons.length - 1, on: { click: () => moveRow(1) } }, icon('mdi:chevron-down')),
        ),
        h('button', {
          class: `ir-mini-btn icon-only${man.iconPickerBtnId === btn.id ? ' active' : ''}`,
          type: 'button',
          title: 'Choose icon',
          on: {
            click: () => {
              man.iconPickerBtnId = man.iconPickerBtnId === btn.id ? null : btn.id;
              this._renderManual();
            },
          },
        }, icon(btn.icon || 'mdi:gesture-tap-button')),
        h('input', {
          class: 'ir-inline-input',
          type: 'text',
          value: btn.label || '',
          placeholder: 'Label',
          on: {
            input: (ev) => {
              btn.label = ev.target.value;
              preview.data = { hass: this._hass, remote: man.draft, bridge, mode: 'preview' };
            },
          },
        }),
        h('button', {
          class: `ir-mini-btn${isFull ? ' active' : ''}`,
          type: 'button',
          title: 'Toggle full-width button',
          text: isFull ? 'Full' : '1×',
          on: {
            click: () => {
              btn.span = isFull ? 1 : cols;
              this._renderManual();
            },
          },
        }),
        h('button', {
          class: `ir-mini-btn${btn.tone === 'accent' ? ' active' : ''}`,
          type: 'button',
          title: 'Highlight with accent color',
          on: {
            click: () => {
              btn.tone = btn.tone === 'accent' ? 'default' : 'accent';
              this._renderManual();
            },
          },
        }, icon('mdi:palette-outline')),
        isLearning
          ? h('button', {
              class: 'ir-mini-btn active',
              type: 'button',
              on: {
                click: () => {
                  this._cancelActiveLearn(bridge?.bridge_id);
                  man.learningBtnId = null;
                  this._renderManual();
                },
              },
            }, icon('mdi:close'), 'Cancel')
          : h('button', {
              class: `ir-mini-btn${learned ? '' : ' active'}`,
              type: 'button',
              disabled: !bridge?.online || Boolean(man.learningBtnId),
              on: {
                click: async () => {
                  man.learningBtnId = btn.id;
                  man.error = '';
                  this._renderManual();
                  try {
                    const sig = await this._runLearn(bridge.bridge_id, {
                      remoteDevice: man.draft.name || 'ir_remote',
                      remoteCommand: btn.id,
                    });
                    if (sig) {
                      btn.signal = sig;
                      toast(this, `Learned ${btn.label}`);
                    }
                  } catch (err) {
                    if (err?.code !== 'cancelled') {
                      man.error = err?.message || `Failed to learn ${btn.label}.`;
                    }
                  }
                  man.learningBtnId = null;
                  this._renderManual();
                },
              },
            }, icon(learned ? 'mdi:check-circle' : 'mdi:access-point-network'), learned ? 'Re-learn' : 'Learn'),
        h('button', {
          class: 'ir-mini-btn',
          type: 'button',
          disabled: !learned || !bridge?.online,
          title: 'Send test IR signal now',
          on: {
            click: async () => {
              try {
                await this._hass.callWS({
                  type: 'rf_dashboard/ir/send',
                  bridge_id: bridge.bridge_id,
                  signal: btn.signal,
                  repeats: btn.repeats || 1,
                });
                toast(this, `Sent ${btn.label}`);
              } catch (err) {
                man.error = err?.message || `Failed to test ${btn.label}.`;
                this._renderManual();
              }
            },
          },
        }, icon('mdi:send'), 'Test'),
        h('button', {
          class: `ir-mini-btn icon-only${man.expandedCodeBtnId === btn.id ? ' active' : ''}`,
          type: 'button',
          title: 'Edit raw IR code & options',
          on: {
            click: () => {
              man.expandedCodeBtnId = man.expandedCodeBtnId === btn.id ? null : btn.id;
              this._renderManual();
            },
          },
        }, icon('mdi:code-tags')),
        h('button', {
          class: 'ir-mini-btn icon-only danger',
          type: 'button',
          title: 'Delete button',
          on: {
            click: () => {
              man.draft.buttons.splice(idx, 1);
              this._renderManual();
            },
          },
        }, icon('mdi:delete-outline')),
      );
      row.append(mainLine);

      if (isLearning) {
        row.append(h('div', {
          class: 'ui-meta',
          style: { color: 'var(--c-accent)' },
          text: `Listening on ${bridge?.name || 'IR bridge'}… aim your remote and press ${btn.label}.`,
        }));
      }

      // Inline Icon Picker
      if (man.iconPickerBtnId === btn.id) {
        const icGrid = h('div', { class: 'ir-icon-grid' });
        for (const icName of QUICK_ICONS) {
          icGrid.append(h('button', {
            type: 'button',
            class: 'ir-icon-pick',
            title: icName,
            dataset: { selected: String(btn.icon === icName) },
            on: {
              click: () => {
                btn.icon = icName;
                man.iconPickerBtnId = null;
                this._renderManual();
              },
            },
          }, icon(icName)));
        }
        const customIc = h('input', {
          class: 'ir-inline-input',
          type: 'text',
          value: btn.icon || '',
          placeholder: 'mdi:custom-icon',
          on: {
            change: (ev) => {
              const v = ev.target.value.trim();
              if (v.startsWith('mdi:')) { btn.icon = v; this._renderManual(); }
            },
          },
        });
        row.append(h('div', { class: 'ir-code-drawer' }, icGrid, customIc));
      }

      // Inline Raw Code / Repeats / Sublabel Drawer
      if (man.expandedCodeBtnId === btn.id) {
        const codeTa = h('textarea', {
          class: 'ir-textarea',
          rows: 2,
          placeholder: 'Tuya/SmartIR base64, Pronto hex (0000 ...), or raw timings [9000, -4500, ...]',
          value: serializeSignalForInput(btn.signal),
        });
        const repInput = h('input', {
          class: 'ir-input',
          type: 'number',
          min: 1,
          max: 10,
          value: String(btn.repeats || 1),
          on: { change: (ev) => { btn.repeats = Math.max(1, Math.min(10, Number(ev.target.value) || 1)); } },
        });
        const subInput = h('input', {
          class: 'ir-input',
          type: 'text',
          value: btn.sublabel || '',
          placeholder: 'Optional tooltip hint (e.g. Heat / ECO)',
          on: { input: (ev) => { btn.sublabel = ev.target.value; } },
        });
        row.append(
          h('div', { class: 'ir-code-drawer' },
            h('div', { class: 'ui-meta', text: `Signal: ${signalSummary(btn.signal)}` }),
            codeTa,
            h('div', { class: 'ir-field-grid' },
              h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Hint / sublabel' }), subInput),
              h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Send repeats' }), repInput),
            ),
            h('div', { class: 'ir-row-actions' },
              h('button', {
                class: 'ir-mini-btn active',
                type: 'button',
                on: {
                  click: () => {
                    btn.signal = parseManualCodeInput(codeTa.value, btn.signal);
                    man.expandedCodeBtnId = null;
                    this._renderManual();
                  },
                },
              }, 'Save code'),
              btn.signal
                ? h('button', {
                    class: 'ir-mini-btn danger',
                    type: 'button',
                    on: {
                      click: () => { btn.signal = null; man.expandedCodeBtnId = null; this._renderManual(); },
                    },
                  }, 'Clear code')
                : null,
            ),
          ),
        );
      }

      list.append(row);
    });
    rightCol.append(list);

    body.append(h('div', { class: 'ir-manual-layout' }, leftCol, rightCol));

    const saveManual = async (deploy) => {
      if (!man.draft.name?.trim()) {
        man.error = 'Remote name is required.';
        this._renderManual();
        return;
      }
      man.saving = true;
      man.error = '';
      this._renderManual();
      try {
        await this._hass.callWS({
          type: 'rf_dashboard/ir/remote/save',
          remote: { ...man.draft, deployed: deploy },
        });
        dlg.close();
        toast(this, man.isEdit ? `Updated ${man.draft.name}` : (deploy ? `Deployed ${man.draft.name}` : `Saved draft ${man.draft.name}`));
        await this._refresh();
      } catch (err) {
        man.saving = false;
        man.error = err?.message || 'Could not save remote.';
        this._renderManual();
      }
    };

    const foot = h('div', { class: 'ir-dlg-foot' },
      h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Cancel'),
      h('div', { class: 'ir-dlg-foot-r' },
        h('button', {
          class: 'ui-btn',
          type: 'button',
          disabled: man.saving || Boolean(man.learningBtnId),
          on: { click: () => saveManual(false) },
        }, 'Save draft'),
        h('button', {
          class: 'ui-btn ui-btn-primary',
          type: 'button',
          disabled: man.saving || Boolean(man.learningBtnId),
          on: { click: () => saveManual(true) },
        }, icon('mdi:check'), man.isEdit ? 'Save & deploy' : 'Deploy to IR tab'),
      ),
    );

    dlg.append(head, body, foot);
  }

  // -------------------------------------------------------------------------
  // Quick Single-Button Teach Dialog (tapping an unlearned key on a card)
  // -------------------------------------------------------------------------

  _openQuickTeach(remote, btn) {
    this._quickTeach = {
      remote: deepClone(remote),
      buttonId: btn.id,
      listening: false,
      countdown: 0,
      signal: btn.signal ? deepClone(btn.signal) : null,
      error: '',
      status: '',
    };
    this._renderQuickTeach();
    if (!this._quickDlg.open) this._quickDlg.showModal();
  }

  _renderQuickTeach() {
    const qt = this._quickTeach;
    if (!qt || !this._ui) return;
    const { h, clear, icon, toast } = this._ui;
    const dlg = this._quickDlg;
    clear(dlg);

    const btn = (qt.remote.buttons || []).find((b) => b.id === qt.buttonId);
    const bridge = this._bridgeById(qt.remote.bridge_id) || this._bridges[0] || null;

    const head = h('div', { class: 'ir-dlg-head' },
      h('div', { class: 'ir-dlg-head-l' },
        icon(btn?.icon || 'mdi:remote'),
        h('h2', { class: 'ir-dlg-title', text: `Teach ${btn?.label || 'button'}` }),
      ),
      h('button', { class: 'ir-close-btn', type: 'button', on: { click: () => dlg.close() } }, icon('mdi:close')),
    );

    const body = h('div', { class: 'ir-dlg-body' });
    if (qt.error) body.append(h('div', { class: 'ir-error-banner', text: qt.error }));

    const start = async () => {
      if (!bridge?.online) {
        qt.error = 'Assigned IR bridge is offline.';
        this._renderQuickTeach();
        return;
      }
      qt.listening = true;
      qt.error = '';
      this._renderQuickTeach();
      try {
        const sig = await this._runLearn(bridge.bridge_id, {
          remoteDevice: qt.remote.name,
          remoteCommand: qt.buttonId,
          onTick: (sec) => {
            qt.countdown = sec;
            const el = dlg.querySelector('[data-role="qt-timer"]');
            if (el) el.textContent = `Listening… ${sec}s left`;
          },
        });
        qt.listening = false;
        if (sig) qt.signal = sig;
      } catch (err) {
        qt.listening = false;
        if (err?.code !== 'cancelled') qt.error = err?.message || 'No IR signal received.';
      }
      this._renderQuickTeach();
    };

    if (qt.listening) {
      body.append(
        h('div', { class: 'ir-listen-box' },
          h('div', { class: 'ir-listen-ring' }, icon('mdi:access-point-network')),
          h('div', { style: { 'font-weight': '600' }, text: `Press ${btn?.label} on your physical remote toward ${bridge?.name || 'the bridge'}` }),
          h('div', { class: 'ir-listen-timer', dataset: { role: 'qt-timer' }, text: `Listening… ${qt.countdown || 30}s left` }),
          h('button', {
            class: 'ui-btn',
            type: 'button',
            on: { click: () => { this._cancelActiveLearn(bridge?.bridge_id); qt.listening = false; this._renderQuickTeach(); } },
          }, 'Cancel'),
        ),
      );
    } else if (qt.signal) {
      body.append(
        h('div', { class: 'ir-captured-box' },
          h('strong', { style: { color: 'var(--c-ok)' }, text: `Captured (${signalSummary(qt.signal)})` }),
          qt.status ? h('div', { class: 'ui-sub', text: qt.status }) : null,
          h('div', { class: 'ir-row-actions' },
            h('button', {
              class: 'ui-btn ui-btn-transmit',
              type: 'button',
              disabled: !bridge?.online,
              on: {
                click: async () => {
                  try {
                    await this._hass.callWS({ type: 'rf_dashboard/ir/send', bridge_id: bridge.bridge_id, signal: qt.signal });
                    qt.status = `Sent test signal via ${bridge.name}`;
                  } catch (err) {
                    qt.error = err?.message || 'Test failed.';
                  }
                  this._renderQuickTeach();
                },
              },
            }, icon('mdi:send'), 'Test'),
            h('button', { class: 'ui-btn', type: 'button', on: { click: start } }, icon('mdi:refresh'), 'Re-learn'),
          ),
        ),
      );
    } else {
      body.append(
        h('div', { class: 'ir-listen-box' },
          h('p', { class: 'ui-sub', text: `Ready to capture ${btn?.label} for ${qt.remote.name} using ${bridge?.name || 'your IR bridge'}.` }),
          h('button', { class: 'ui-btn ui-btn-primary', type: 'button', disabled: !bridge?.online, on: { click: start } }, icon('mdi:access-point-network'), 'Listen for IR signal'),
        ),
      );
    }

    const foot = h('div', { class: 'ir-dlg-foot' },
      h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Cancel'),
      h('button', {
        class: 'ui-btn ui-btn-primary',
        type: 'button',
        disabled: !qt.signal || qt.listening,
        on: {
          click: async () => {
            if (btn) btn.signal = qt.signal;
            await this._hass.callWS({ type: 'rf_dashboard/ir/remote/save', remote: qt.remote });
            dlg.close();
            toast(this, `Saved ${btn?.label}`);
            await this._refresh();
          },
        },
      }, 'Save button'),
    );

    dlg.append(head, body, foot);
  }

  // -------------------------------------------------------------------------
  // Bridge Quick IR Sniffer / Tester
  // -------------------------------------------------------------------------

  _openSniffer(bridge) {
    this._sniffer = { bridge, listening: false, countdown: 0, signal: null, error: '', status: '' };
    this._renderSniffer();
    if (!this._snifferDlg.open) this._snifferDlg.showModal();
  }

  _renderSniffer() {
    const sn = this._sniffer;
    if (!sn || !this._ui) return;
    const { h, clear, icon, toast } = this._ui;
    const dlg = this._snifferDlg;
    clear(dlg);

    const head = h('div', { class: 'ir-dlg-head' },
      h('div', { class: 'ir-dlg-head-l' },
        icon('mdi:radar'),
        h('h2', { class: 'ir-dlg-title', text: `Test ${sn.bridge.name}` }),
      ),
      h('button', { class: 'ir-close-btn', type: 'button', on: { click: () => dlg.close() } }, icon('mdi:close')),
    );

    const body = h('div', { class: 'ir-dlg-body' });
    if (sn.error) body.append(h('div', { class: 'ir-error-banner', text: sn.error }));

    const run = async () => {
      sn.listening = true;
      sn.error = '';
      sn.status = '';
      this._renderSniffer();
      try {
        const sig = await this._runLearn(sn.bridge.bridge_id, {
          onTick: (sec) => {
            sn.countdown = sec;
            const el = dlg.querySelector('[data-role="sn-timer"]');
            if (el) el.textContent = `Listening… ${sec}s left`;
          },
        });
        sn.listening = false;
        sn.signal = sig;
      } catch (err) {
        sn.listening = false;
        if (err?.code !== 'cancelled') sn.error = err?.message || 'No IR signal detected.';
      }
      this._renderSniffer();
    };

    if (sn.listening) {
      body.append(
        h('div', { class: 'ir-listen-box' },
          h('div', { class: 'ir-listen-ring' }, icon('mdi:access-point-network')),
          h('div', { style: { 'font-weight': '600' }, text: 'Press any button on a physical IR remote' }),
          h('div', { class: 'ir-listen-timer', dataset: { role: 'sn-timer' }, text: `Listening… ${sn.countdown || 30}s left` }),
          h('button', {
            class: 'ui-btn',
            type: 'button',
            on: { click: () => { this._cancelActiveLearn(sn.bridge.bridge_id); sn.listening = false; this._renderSniffer(); } },
          }, 'Cancel'),
        ),
      );
    } else {
      body.append(
        h('p', { class: 'ui-sub', text: 'Verify your IR bridge receives signals cleanly, inspect the captured code, and replay it live.' }),
        h('div', { class: 'ir-row-actions' },
          h('button', { class: 'ui-btn ui-btn-primary', type: 'button', on: { click: run } }, icon('mdi:access-point-network'), sn.signal ? 'Capture another' : 'Listen for IR signal'),
          sn.signal
            ? h('button', {
                class: 'ui-btn ui-btn-transmit',
                type: 'button',
                on: {
                  click: async () => {
                    try {
                      await this._hass.callWS({ type: 'rf_dashboard/ir/send', bridge_id: sn.bridge.bridge_id, signal: sn.signal });
                      sn.status = 'Replayed signal cleanly.';
                    } catch (err) {
                      sn.error = err?.message || 'Replay failed.';
                    }
                    this._renderSniffer();
                  },
                },
              }, icon('mdi:send'), 'Replay signal')
            : null,
        ),
      );
      if (sn.signal) {
        const raw = serializeSignalForInput(sn.signal);
        body.append(
          h('div', { class: 'ir-captured-box' },
            h('strong', { style: { color: 'var(--c-ok)' }, text: `Captured: ${signalSummary(sn.signal)} (${sn.signal.modulation || 38000} Hz)` }),
            sn.status ? h('div', { class: 'ui-sub', text: sn.status }) : null,
            h('pre', { class: 'ir-code-pre', text: raw }),
            h('div', { class: 'ir-row-actions' },
              h('button', {
                class: 'ir-mini-btn',
                type: 'button',
                on: {
                  click: async () => {
                    const ok = await copyTextSafe(raw);
                    toast(this, ok ? 'Copied IR code' : 'Select and copy the code above');
                  },
                },
              }, icon('mdi:content-copy'), 'Copy code'),
            ),
          ),
        );
      }
    }

    const foot = h('div', { class: 'ir-dlg-foot' },
      h('span', { class: 'ui-meta', text: ADAPTER_LABELS[sn.bridge.adapter] || sn.bridge.adapter }),
      h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Done'),
    );
    dlg.append(head, body, foot);
  }

  // -------------------------------------------------------------------------
  // Card Actions: Duplicate, Delete, Copy Standalone Card YAML
  // -------------------------------------------------------------------------

  async _duplicateRemote(remote) {
    try {
      await this._hass.callWS({ type: 'rf_dashboard/ir/remote/duplicate', remote_id: remote.id });
      this._ui.toast(this, `Duplicated ${remote.name}`);
      await this._refresh();
    } catch (err) {
      this._ui.toast(this, err?.message || 'Could not duplicate remote');
    }
  }

  async _deleteRemote(remote) {
    const ok = await this._ui.confirmAction(this.shadowRoot, {
      title: `Delete ${remote.name}?`,
      text: 'This removes the virtual remote and its stored IR button codes from Home Assistant.',
      confirm: 'Delete remote',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this._hass.callWS({ type: 'rf_dashboard/ir/remote/delete', remote_id: remote.id });
      this._ui.toast(this, `Deleted ${remote.name}`);
      await this._refresh();
    } catch (err) {
      this._ui.toast(this, err?.message || 'Could not delete remote');
    }
  }

  _openYamlDialog(remote) {
    const { h, clear, icon, toast } = this._ui;
    const dlg = this._yamlDlg;
    clear(dlg);

    const yaml = `type: custom:ir-remote-card\nremote_id: ${remote.id}`;
    const svcYaml = `action: rf_dashboard.send_ir\ndata:\n  remote_id: ${remote.id}\n  button_id: ${(remote.buttons?.find((b) => b.kind !== 'divider')?.id) || 'power'}`;

    dlg.append(
      h('div', { class: 'ir-dlg-head' },
        h('div', { class: 'ir-dlg-head-l' }, icon('mdi:code-tags'), h('h2', { class: 'ir-dlg-title', text: `Use ${remote.name} anywhere` })),
        h('button', { class: 'ir-close-btn', type: 'button', on: { click: () => dlg.close() } }, icon('mdi:close')),
      ),
      h('div', { class: 'ir-dlg-body' },
        h('div', { class: 'ir-field' },
          h('label', { class: 'ir-label', text: 'Add this card to any Home Assistant dashboard' }),
          h('pre', { class: 'ir-code-pre', text: yaml }),
        ),
        h('div', { class: 'ir-field' },
          h('label', { class: 'ir-label', text: 'Call from an automation or script' }),
          h('pre', { class: 'ir-code-pre', text: svcYaml }),
        ),
      ),
      h('div', { class: 'ir-dlg-foot' },
        h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Close'),
        h('button', {
          class: 'ui-btn ui-btn-primary',
          type: 'button',
          on: {
            click: async () => {
              const ok = await copyTextSafe(yaml);
              toast(this, ok ? 'Copied card YAML' : 'Select and copy the YAML above');
            },
          },
        }, icon('mdi:content-copy'), 'Copy card YAML'),
      ),
    );
    if (!dlg.open) dlg.showModal();
  }
}

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, IrDashboardCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: 'IR Dashboard',
    description: 'Bridge-agnostic IR remote manager, guided learning wizard, manual builder, and virtual remotes.',
  });
}
