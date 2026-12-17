// IR Dashboard custom Lovelace card — the IR tab of RF Dashboard.
// Mobile-first zero-horizontal-scroll design across phone (iPhone), tablet, laptop,
// desktop, and wall displays. Includes the 3-step Guided Wizard, Manual Custom Remote
// Builder, searchable 9,000+ local IR Code Library (Flipper-IRDB + SmartIR + custom
// uploads), and IR Library auto-update settings.

const CARD_TAG = 'ir-dashboard-card';
const VERSION_QUERY = new URL(import.meta.url).search;

let uiPromise = null;
let remoteCardPromise = null;
let artPromise = null;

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

function loadArt() {
  if (!artPromise) {
    artPromise = import(new URL(`./ir-device-art.js${VERSION_QUERY}`, import.meta.url).href).catch((err) => {
      artPromise = null;
      throw err;
    });
  }
  return artPromise;
}

const ADAPTER_LABELS = {
  z2m_hybrid: 'Zigbee2MQTT + Native IR',
  z2m_tuya: 'Zigbee2MQTT IR',
  ha_infrared: 'Native HA Infrared',
  ha_remote: 'HA Remote Bridge',
};

const SOURCE_LABELS = {
  flipper_irdb: 'Flipper-IRDB',
  smartir: 'SmartIR',
  custom: 'Custom',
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
  'mdi:remote', 'mdi:sleep', 'mdi:blinds-open', 'mdi:gesture-tap-button',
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

  if (/^0000(\s+[0-9a-fA-F]{4}){5,}$/.test(text)) {
    return {
      format: 'pronto',
      pronto: text.replace(/\s+/g, ' '),
      modulation: existing?.modulation || 38000,
      captured_at: new Date().toISOString(),
    };
  }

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

function fmtKb(bytes) {
  if (!bytes) return '';
  return bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 102.4) / 10} KB`;
}

function fmtCount(n) {
  try { return Number(n || 0).toLocaleString(); } catch { return String(n || 0); }
}

function fmtShortDate(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const CARD_CSS = `
:host {
  overflow-x: hidden;
  max-width: 100%;
}
.ui-shell, .ui-module {
  max-width: 100%;
  overflow-x: hidden;
}
.ui-verdict-aside {
  flex-wrap: wrap;
}

.ir-bridges-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr));
  gap: 14px;
}
.ir-bridge-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--r-well);
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 9%, transparent);
  min-width: 0;
}
.ir-bridge-card[data-selected="true"] { border-color: var(--c-accent); }
.ir-bridge-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.ir-bridge-id { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ir-bridge-name {
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-bridge-model { font-size: 12.5px; line-height: 17px; color: var(--c-muted); }
.ir-pills { display: flex; flex-wrap: wrap; gap: 6px; }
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
  max-width: 100%;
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
.ir-filters { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; max-width: 100%; }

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
    radial-gradient(ellipse 75% 65% at 90% 10%, color-mix(in srgb, #E87B35 14%, transparent), transparent 70%),
    var(--c-recess);
  border: 1px solid color-mix(in srgb, #E87B35 26%, transparent);
  min-width: 0;
}
.ir-starter-title { font-size: 18px; line-height: 24px; font-weight: 600; letter-spacing: -0.015em; }
.ir-starter-body { font-size: 13.5px; line-height: 20px; color: var(--c-muted); margin-top: 4px; }
.ir-starter-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.ir-starter-alt { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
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
  min-width: 0;
  transition: border-color 150ms ease, background-color 150ms ease;
}
.ir-starter-tile:hover:not(:disabled) {
  border-color: var(--c-accent);
  background: color-mix(in srgb, var(--c-accent) 7%, var(--c-recess));
}
.ir-starter-tile:disabled { opacity: 0.5; cursor: not-allowed; }
.ir-starter-tile-ic {
  width: 40px;
  height: 40px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  background: var(--c-surface);
  color: var(--c-accent);
  flex: none;
}
.ir-starter-tile-ic ha-icon { --mdc-icon-size: 21px; }
.ir-starter-tile-t { font-size: 14.5px; font-weight: 600; }
.ir-starter-tile-s { font-size: 12.5px; color: var(--c-muted); margin-top: 2px; line-height: 17px; }

/* Dialogs — Centered modal on desktop/tablet, full-bleed mobile sheet on phone */
dialog.ir-dlg {
  border: 1px solid color-mix(in srgb, var(--c-ink) 14%, transparent);
  padding: 0;
  color: var(--c-ink);
  border-radius: var(--r-module);
  background: var(--ha-dialog-surface-background, var(--c-surface));
  box-shadow: 0 28px 72px rgba(0, 0, 0, 0.42);
  width: min(880px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  max-height: calc(100dvh - 32px);
  overflow: hidden;
  display: none;
  flex-direction: column;
}
dialog.ir-dlg[open] { display: flex; }
dialog.ir-dlg.ir-dlg-manual { width: min(1060px, calc(100vw - 24px)); }
dialog.ir-dlg.ir-dlg-sm { width: min(560px, calc(100vw - 24px)); }
dialog.ir-dlg::backdrop {
  background: rgba(8, 12, 18, 0.54);
  backdrop-filter: blur(4px);
}
.ir-dlg-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 15px 20px;
  border-bottom: 1px solid var(--c-line);
  flex: none;
  min-width: 0;
}
.ir-dlg-head-l {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1 1 auto;
}
.ir-dlg-title {
  font-size: 17px;
  line-height: 23px;
  font-weight: 600;
  letter-spacing: -0.015em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-dlg-head-r {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
.ir-close-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--c-muted);
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}
.ir-close-btn:hover { background: color-mix(in srgb, var(--c-ink) 8%, transparent); color: var(--c-ink); }
.ir-dlg-subbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--c-line);
  background: color-mix(in srgb, var(--c-ink) 2%, var(--c-surface));
  flex: none;
  max-width: 100%;
  overflow-x: hidden;
}
.ir-dlg-body {
  padding: 18px 20px;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.ir-dlg-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 12px 20px;
  border-top: 1px solid var(--c-line);
  background: color-mix(in srgb, var(--c-ink) 2.5%, var(--c-surface));
  flex: none;
}
.ir-dlg-foot-r {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Custom Device Type Combobox (with icons & search; fixed popover escapes overflow) */
.ir-dt-wrap { position: relative; width: 100%; min-width: 0; }
.ir-dt-trigger {
  appearance: none;
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--c-ink) 16%, transparent);
  background: var(--c-recess);
  color: var(--c-ink);
  cursor: pointer;
  text-align: left;
  transition: border-color 150ms ease;
}
.ir-dt-trigger:hover { border-color: var(--c-accent); }
.ir-dt-trigger-l { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto; }
.ir-dt-ic {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  flex: none;
}
.ir-dt-ic ha-icon { --mdc-icon-size: 19px; }
.ir-dt-text { min-width: 0; flex: 1 1 auto; }
.ir-dt-name {
  font-size: 14px;
  font-weight: 600;
  line-height: 19px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-dt-hint {
  font-size: 12px;
  line-height: 16px;
  color: var(--c-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-dt-popover {
  position: fixed;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  max-height: min(410px, 60dvh);
  border-radius: 14px;
  background: var(--ha-dialog-surface-background, var(--c-surface));
  border: 1px solid color-mix(in srgb, var(--c-ink) 18%, transparent);
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.44);
  overflow: hidden;
}
.ir-dt-search-wrap {
  padding: 10px;
  border-bottom: 1px solid var(--c-line);
  display: flex;
  align-items: center;
  gap: 8px;
  background: color-mix(in srgb, var(--c-ink) 2.5%, var(--c-surface));
}
.ir-dt-search-wrap ha-icon { --mdc-icon-size: 18px; color: var(--c-muted); }
.ir-dt-search {
  border: 0;
  background: transparent;
  color: var(--c-ink);
  font: inherit;
  font-size: 14px;
  width: 100%;
  outline: none;
}
.ir-dt-list { overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 2px; }
.ir-dt-group { font-size: 11.5px; font-weight: 600; color: var(--c-muted); padding: 9px 10px 4px; }
.ir-dt-option {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--c-ink);
  width: 100%;
  padding: 9px 10px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  text-align: left;
}
.ir-dt-option:hover { background: color-mix(in srgb, var(--c-ink) 7%, transparent); }
.ir-dt-option[data-selected="true"] { background: color-mix(in srgb, var(--c-accent) 13%, transparent); }
.ir-dt-option-l { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ir-dt-option-ic { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; flex: none; }
.ir-dt-option-ic ha-icon { --mdc-icon-size: 18px; }
.ir-dt-option-name { font-size: 13.5px; font-weight: 500; line-height: 18px; }
.ir-dt-option-hint { font-size: 11.5px; line-height: 15px; color: var(--c-muted); }

/* Faceted Filter Chips & IR Library Browser */
.ir-lib-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  max-width: 100%;
}
.ir-search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  min-height: 42px;
  border-radius: 11px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 15%, transparent);
}
.ir-search-bar:focus-within {
  border-color: var(--c-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-accent) 22%, transparent);
}
.ir-search-bar ha-icon { --mdc-icon-size: 18px; color: var(--c-muted); }
.ir-search-input {
  border: 0;
  background: transparent;
  color: var(--c-ink);
  font: inherit;
  font-size: 14px;
  width: 100%;
  min-width: 0;
  outline: none;
  padding: 9px 0;
}
.ir-chip-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}
.ir-chip-rail {
  display: flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  padding: 2px 1px;
}
.ir-chip-rail::-webkit-scrollbar { display: none; }
.ir-filter-chip {
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--c-ink) 13%, transparent);
  background: var(--c-recess);
  color: var(--c-ink);
  border-radius: 999px;
  padding: 6px 11px;
  min-height: 34px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  flex: none;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.ir-filter-chip ha-icon { --mdc-icon-size: 15px; color: var(--c-muted); }
.ir-filter-chip:hover { border-color: var(--c-accent); }
.ir-filter-chip[data-active="true"] {
  background: color-mix(in srgb, var(--c-accent) 16%, var(--c-surface));
  border-color: var(--c-accent);
  color: var(--c-ink);
  font-weight: 600;
}
.ir-filter-chip[data-active="true"] ha-icon { color: var(--c-accent); }
.ir-chip-cnt {
  font-size: 11px;
  color: var(--c-muted);
  font-variant-numeric: tabular-nums;
}

.ir-lib-list {
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
  overflow: hidden;
  min-width: 0;
}
.ir-lib-row {
  appearance: none;
  border: 0;
  border-bottom: 1px solid var(--c-line);
  background: transparent;
  color: var(--c-ink);
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  text-align: left;
  width: 100%;
  min-width: 0;
  transition: background-color 130ms ease;
}
.ir-lib-row:last-child { border-bottom: 0; }
.ir-lib-row:hover { background: color-mix(in srgb, var(--c-accent) 8%, transparent); }
.ir-lib-row-l { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto; }
.ir-lib-row-text { min-width: 0; flex: 1 1 auto; }
.ir-lib-model {
  font-size: 14px;
  font-weight: 600;
  line-height: 19px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-lib-meta {
  font-size: 12px;
  color: var(--c-muted);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ir-lib-row-r {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  color: var(--c-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.ir-lib-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
  min-width: 0;
}
.ir-lib-btn-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
  gap: 8px;
}
.ir-lib-key-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--c-surface);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
  min-width: 0;
}
.ir-lib-key-item[data-checked="true"] {
  border-color: color-mix(in srgb, var(--c-accent) 44%, transparent);
}
.ir-lib-key-l {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 auto;
  cursor: pointer;
}
.ir-lib-key-lbl {
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Visual / Smart Image Uploader */
.ir-visual-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 9%, transparent);
  min-width: 0;
}
.ir-upload-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px 12px;
  border-radius: 10px;
  border: 1.5px dashed color-mix(in srgb, var(--c-ink) 22%, transparent);
  background: color-mix(in srgb, var(--c-ink) 2%, transparent);
  text-align: center;
  cursor: pointer;
  width: 100%;
  transition: border-color 150ms ease, background-color 150ms ease;
}
.ir-upload-drop:hover,
.ir-upload-drop[data-drag="true"] {
  border-color: var(--c-accent);
  background: color-mix(in srgb, var(--c-accent) 8%, transparent);
}
.ir-upload-drop ha-icon { --mdc-icon-size: 24px; color: var(--c-accent); }
.ir-img-ready {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--c-surface);
  border: 1px solid var(--c-line);
}
.ir-img-thumb { width: 44px; height: 36px; border-radius: 6px; object-fit: cover; background: var(--c-recess); flex: none; }

/* Stepper */
.ir-steps {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--c-line);
  background: color-mix(in srgb, var(--c-ink) 2%, var(--c-surface));
  overflow-x: auto;
  scrollbar-width: none;
  flex: none;
}
.ir-steps::-webkit-scrollbar { display: none; }
.ir-step {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px 5px 7px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: var(--c-muted);
  white-space: nowrap;
  flex: none;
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
.ir-step[data-state="active"] { background: color-mix(in srgb, var(--c-accent) 14%, transparent); color: var(--c-ink); }
.ir-step[data-state="active"] .ir-step-num { background: var(--c-accent); color: var(--c-on-accent); }
.ir-step[data-state="done"] { color: var(--c-ok); }
.ir-step[data-state="done"] .ir-step-num { background: var(--c-ok); color: #ffffff; }
.ir-step-line { width: 14px; height: 1px; background: var(--c-line); flex: none; }

/* Form Controls */
.ir-field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ir-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.ir-field.full { grid-column: 1 / -1; }
.ir-label { font-size: 12.5px; font-weight: 500; color: var(--c-muted); }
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
  max-width: 100%;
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

/* Swatches */
.ir-swatches { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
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
.ir-swatch[data-selected="true"] { border-color: var(--c-ink); box-shadow: 0 0 0 2px var(--c-surface) inset; }

/* Responsive Layouts */
.ir-step1-layout { display: grid; grid-template-columns: minmax(0, 1.18fr) minmax(0, 0.82fr); gap: 20px; align-items: start; }
.ir-teach-layout { display: grid; grid-template-columns: minmax(0, 0.86fr) minmax(0, 1.14fr); gap: 20px; align-items: start; }
.ir-review-layout { display: grid; grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr); gap: 20px; align-items: start; }
.ir-teach-station, .ir-review-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border-radius: 14px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 9%, transparent);
  min-width: 0;
}
.ir-station-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ir-station-btn-id { display: flex; align-items: center; gap: 11px; min-width: 0; }
.ir-station-ic {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: var(--c-surface);
  color: var(--c-accent);
  flex: none;
}
.ir-station-ic ha-icon { --mdc-icon-size: 22px; }
.ir-station-title { font-size: 16.5px; font-weight: 600; }
.ir-station-sub { font-size: 13px; color: var(--c-muted); margin-top: 1px; }

.ir-listen-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 18px 14px;
  border-radius: 12px;
  background: var(--c-surface);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
}
.ir-listen-ring {
  position: relative;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--c-accent);
  background: color-mix(in srgb, var(--c-accent) 14%, transparent);
}
.ir-listen-ring ha-icon { --mdc-icon-size: 26px; }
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
.ir-listen-timer { font-size: 13px; font-weight: 600; color: var(--c-accent); font-variant-numeric: tabular-nums; }

.ir-captured-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--c-ok) 10%, var(--c-surface));
  border: 1px solid color-mix(in srgb, var(--c-ok) 32%, transparent);
}
.ir-captured-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.ir-row-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ir-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 13.5px; flex-wrap: wrap; }
.ir-error-banner {
  padding: 10px 13px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 18px;
  color: var(--c-down);
  background: color-mix(in srgb, var(--c-down) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--c-down) 28%, transparent);
}
.ir-suggest-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--c-accent) 10%, var(--c-recess));
  border: 1px solid color-mix(in srgb, var(--c-accent) 28%, transparent);
  font-size: 12.5px;
}

/* Manual Builder Workbench */
.ir-manual-top {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) minmax(0, 0.85fr);
  gap: 12px;
  align-items: end;
}
.ir-manual-layout {
  display: grid;
  grid-template-columns: minmax(0, 330px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.ir-manual-left { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.ir-manual-settings {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 9%, transparent);
  min-width: 0;
}
.ir-manual-right { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.ir-btn-list { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.ir-btn-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
  min-width: 0;
}
.ir-btn-row[data-learning="true"] {
  border-color: var(--c-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-accent) 20%, transparent);
}
.ir-btn-row-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.ir-btn-row-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ir-mini-btn {
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--c-ink) 12%, transparent);
  background: var(--c-surface);
  color: var(--c-ink);
  border-radius: 8px;
  min-height: 34px;
  padding: 0 10px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  white-space: nowrap;
}
.ir-mini-btn ha-icon { --mdc-icon-size: 16px; }
.ir-mini-btn:hover:not(:disabled) { border-color: var(--c-accent); }
.ir-mini-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ir-mini-btn.icon-only { width: 34px; padding: 0; }
.ir-mini-btn.active {
  background: color-mix(in srgb, var(--c-accent) 16%, var(--c-surface));
  border-color: var(--c-accent);
  color: var(--c-accent);
}
.ir-mini-btn.danger:hover { border-color: var(--c-down); color: var(--c-down); }

.ir-inline-input {
  font: inherit;
  font-size: 14px;
  color: var(--c-ink);
  background: var(--c-surface);
  border: 1px solid color-mix(in srgb, var(--c-ink) 13%, transparent);
  border-radius: 8px;
  padding: 7px 10px;
  min-width: 0;
  flex: 1 1 100px;
  width: 100%;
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
  min-width: 0;
}
.ir-icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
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
  width: 38px;
  height: 38px;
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
  max-width: 100%;
  user-select: all;
  white-space: pre-wrap;
  word-break: break-all;
}

/* Library Settings Source Cards */
.ir-src-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 12px;
  background: var(--c-recess);
  border: 1px solid color-mix(in srgb, var(--c-ink) 10%, transparent);
}
.ir-src-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }

/* Responsive Breakpoints: Tablet (<= 920px) & Phone (<= 680px) */
@media (max-width: 920px) {
  .ir-manual-layout { grid-template-columns: 1fr; }
  .ir-manual-top { grid-template-columns: 1fr 1fr; }
  .ir-manual-top > :first-child { grid-column: 1 / -1; }
  .ir-step1-layout, .ir-teach-layout, .ir-review-layout, .ir-starter {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  dialog.ir-dlg,
  dialog.ir-dlg.ir-dlg-manual,
  dialog.ir-dlg.ir-dlg-sm {
    width: 100%;
    max-width: 100%;
    height: 100dvh;
    max-height: 100dvh;
    margin: 0;
    border-radius: 0;
    border: 0;
  }
  .ir-dlg-head {
    padding: calc(12px + env(safe-area-inset-top, 0px)) 14px 12px;
  }
  .ir-dlg-subbar {
    padding: 8px 14px;
  }
  .ir-dlg-body {
    padding: 14px 14px 20px;
  }
  .ir-dlg-foot {
    padding: 12px 14px calc(12px + env(safe-area-inset-bottom, 0px));
  }
  .ir-dlg-foot-r { flex: 1 1 auto; justify-content: flex-end; }
  .ir-manual-top, .ir-field-grid { grid-template-columns: 1fr; }
  .ir-hide-xs { display: none !important; }
}

@container (max-width: 720px) {
  .ir-starter { grid-template-columns: 1fr; }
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
    this._art = null;
    this._bridges = [];
    this._remotes = [];
    this._presets = [];
    this._deviceTypes = [];
    this._areas = [];
    this._accents = [];
    this._plugs = [];
    this._libStatus = null;
    this._loading = true;
    this._loadError = '';
    this._filterStatus = 'all';
    this._filterBridge = 'all';
    this._unsub = null;
    this._learnTimer = null;
    this._learnCountdown = 0;

    this._wizard = null;
    this._manual = null;
    this._quickTeach = null;
    this._sniffer = null;
    this._libSettings = null;
    this._activePopover = null;
    this._roomPopups = new Set();
    this._browseTimer = null;
    this._cardPool = new Map();
    this._galleryEl = null;
    this._lastBridgesKey = '';
    this._lastFilterKey = '';
  }

  setConfig() {}

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) {
      this._bootstrap();
      return;
    }
    // Keep live room temperature/humidity updated on rendered remote cards
    if (this._remotesBody) {
      for (const card of this._remotesBody.querySelectorAll('ir-remote-card')) {
        card.hass = hass;
      }
    }
  }

  getCardSize() {
    return 8;
  }

  connectedCallback() {
    if (this._hass && !this._ui) this._bootstrap();
  }

  disconnectedCallback() {
    this._clearLearnTimer();
    this._closeDeviceTypePopover();
    if (this._unsub) {
      try { this._unsub(); } catch { /* ignore */ }
      this._unsub = null;
    }
  }

  _isCompactViewport() {
    return window.innerWidth <= 920;
  }

  async _bootstrap() {
    try {
      const [ui, , art] = await Promise.all([loadUi(), loadRemoteCard(), loadArt()]);
      this._ui = ui;
      this._art = art;
      this._deviceTypes = art.DEVICE_TYPE_FALLBACK || [];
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
      const [res, libStatus] = await Promise.all([
        this._hass.callWS({ type: 'rf_dashboard/ir/list' }),
        this._hass.callWS({ type: 'rf_dashboard/ir/library/status' }).catch(() => null),
      ]);
      this._bridges = res?.bridges || [];
      this._remotes = res?.remotes || [];
      this._presets = res?.presets || [];
      this._areas = Array.isArray(res?.areas) ? res.areas : [];
      this._plugs = Array.isArray(res?.plugs) ? res.plugs : [];
      this._libStatus = libStatus;
      this._deviceTypes = (res?.device_types && res.device_types.length)
        ? res.device_types
        : (this._art?.DEVICE_TYPE_FALLBACK || []);
      this._accents = res?.accents || [
        { id: 'ember', label: 'Ember', color: '#E87B35' },
        { id: 'sky', label: 'Sky', color: '#38BDF8' },
        { id: 'teal', label: 'Teal', color: '#3FA7A0' },
        { id: 'amber', label: 'Amber', color: '#F2B84B' },
        { id: 'violet', label: 'Violet', color: '#8B7CF6' },
        { id: 'sage', label: 'Sage', color: '#5DA271' },
        { id: 'indigo', label: 'Indigo', color: '#6366F1' },
        { id: 'slate', label: 'Slate', color: '#7C8A99' },
      ];
      this._loading = false;
    } catch (err) {
      this._loading = false;
      this._loadError = err?.message || 'Could not reach the RF Dashboard integration. Ensure it is installed and loaded.';
    }
    this._renderMain();
  }

  _deviceTypeById(id) {
    return this._deviceTypes.find((d) => d.id === id)
      || this._deviceTypes.find((d) => d.id === 'custom')
      || { id: 'custom', name: 'Custom / Other Device', group: 'Home & utility', icon: 'mdi:remote', accent: '#7C8A99', default_columns: 2, default_chassis: 'handset', hint: 'Start with a clean custom layout' };
  }

  _suggestedButtonsFor(deviceTypeId) {
    const map = this._art?.SUGGESTED_BUTTONS || {};
    const list = map[deviceTypeId] || map.custom || [
      { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    ];
    return deepClone(list).map((b) => ({ ...b, signal: null }));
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
      h('button', {
        class: 'ui-btn',
        type: 'button',
        title: 'IR code database & uploads',
        on: { click: () => this._openLibrarySettings() },
      }, icon('mdi:database-cog-outline'), 'IR library'),
    );

    this._bridgesBody = h('div', {});
    this._bridgesCount = h('span', { class: 'ui-sub' });
    this._bridgesModule = h('section', { class: 'ui-module' },
      h('header', { class: 'ui-module-head' },
        h('h2', { class: 'ui-module-title' }, icon('mdi:access-point'), 'IR bridges', this._bridgesCount),
        h('div', { class: 'ir-row-actions' },
          h('button', { class: 'ui-btn ui-btn-quiet', type: 'button', on: { click: () => this._refresh() } }, icon('mdi:refresh'), 'Refresh'),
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

    this._wizardDlg = h('dialog', { class: 'ir-dlg' });
    this._manualDlg = h('dialog', { class: 'ir-dlg ir-dlg-manual' });
    this._quickDlg = h('dialog', { class: 'ir-dlg ir-dlg-sm' });
    this._snifferDlg = h('dialog', { class: 'ir-dlg ir-dlg-sm' });
    this._libDlg = h('dialog', { class: 'ir-dlg ir-dlg-sm' });
    this._yamlDlg = h('dialog', { class: 'ir-dlg ir-dlg-sm' });

    const onDlgClose = () => {
      this._closeDeviceTypePopover();
      this._cancelActiveLearn();
    };
    this._wizardDlg.addEventListener('close', onDlgClose);
    this._manualDlg.addEventListener('close', onDlgClose);
    this._quickDlg.addEventListener('close', onDlgClose);
    this._snifferDlg.addEventListener('close', onDlgClose);
    this._libDlg.addEventListener('close', onDlgClose);

    const shell = h('div', { class: 'ui-shell' },
      this._verdict.el,
      this._errorHost,
      this._remotesModule,
      this._bridgesModule,
    );

    root.append(shell, this._wizardDlg, this._manualDlg, this._quickDlg, this._snifferDlg, this._libDlg, this._yamlDlg);
  }

  _defaultBridgeId() {
    const online = this._bridges.find((b) => b.online);
    return (online || this._bridges[0])?.bridge_id || '';
  }

  _bridgeById(id) {
    return this._bridges.find((b) => b.bridge_id === id) || null;
  }

  // -------------------------------------------------------------------------
  // Rich Searchable Device-Type Picker (with icons next to every name)
  // -------------------------------------------------------------------------

  _closeDeviceTypePopover() {
    if (this._activePopover) {
      this._activePopover.cleanup?.();
      this._activePopover.el?.remove();
      this._activePopover = null;
    }
    if (this._roomPopups?.size) {
      for (const closeFn of [...this._roomPopups]) closeFn();
      this._roomPopups.clear();
    }
  }

  _createDeviceTypePicker(dialogEl, selectedId, onSelect) {
    const { h, icon } = this._ui;
    const current = this._deviceTypeById(selectedId);

    const trigger = h('button', {
      type: 'button',
      class: 'ir-dt-trigger',
      attrs: { 'aria-haspopup': 'listbox', 'aria-expanded': 'false' },
    },
      h('span', { class: 'ir-dt-trigger-l' },
        h('span', {
          class: 'ir-dt-ic',
          style: { color: current.accent, background: `color-mix(in srgb, ${current.accent} 16%, transparent)` },
        }, icon(current.icon)),
        h('span', { class: 'ir-dt-text' },
          h('div', { class: 'ir-dt-name', text: current.name }),
          h('div', { class: 'ir-dt-hint', text: current.hint }),
        ),
      ),
      icon('mdi:chevron-down'),
    );

    trigger.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (this._activePopover?.trigger === trigger) {
        this._closeDeviceTypePopover();
        return;
      }
      this._closeDeviceTypePopover();
      this._openDeviceTypePopover(dialogEl, trigger, selectedId, onSelect);
    });

    return h('div', { class: 'ir-dt-wrap' }, trigger);
  }

  _openDeviceTypePopover(dialogEl, trigger, selectedId, onSelect) {
    const { h, clear, icon } = this._ui;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const popWidth = Math.min(Math.max(rect.width, 280), window.innerWidth - 20);

    const pop = h('div', {
      class: 'ir-dt-popover',
      attrs: { role: 'listbox', 'aria-label': 'Device type' },
      style: {
        left: `${Math.max(10, Math.min(rect.left, window.innerWidth - popWidth - 10))}px`,
        width: `${popWidth}px`,
        top: spaceBelow >= 210 ? `${rect.bottom + 6}px` : `${Math.max(10, rect.top - Math.min(370, rect.top - 10))}px`,
      },
    });

    const listEl = h('div', { class: 'ir-dt-list' });
    const searchInput = h('input', {
      class: 'ir-dt-search',
      type: 'search',
      placeholder: `Search ${this._deviceTypes.length} device types…`,
      on: { input: () => renderOptions(searchInput.value) },
    });

    const renderOptions = (query = '') => {
      clear(listEl);
      const q = query.trim().toLowerCase();
      const filtered = this._deviceTypes.filter((dt) => (
        !q
        || dt.name.toLowerCase().includes(q)
        || (dt.hint || '').toLowerCase().includes(q)
        || (dt.group || '').toLowerCase().includes(q)
      ));
      if (!filtered.length) {
        listEl.append(h('div', { class: 'ui-empty', style: { padding: '14px' }, text: 'No matching device types.' }));
        return;
      }

      const groups = new Map();
      for (const dt of filtered) {
        const g = dt.group || 'Other';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(dt);
      }

      for (const [groupName, items] of groups) {
        listEl.append(h('div', { class: 'ir-dt-group', text: groupName }));
        for (const dt of items) {
          const isSel = dt.id === selectedId;
          listEl.append(h('button', {
            type: 'button',
            class: 'ir-dt-option',
            dataset: { selected: String(isSel) },
            attrs: { role: 'option', 'aria-selected': String(isSel) },
            on: {
              click: (e) => {
                e.stopPropagation();
                this._closeDeviceTypePopover();
                onSelect(dt);
              },
            },
          },
            h('span', { class: 'ir-dt-option-l' },
              h('span', {
                class: 'ir-dt-option-ic',
                style: { color: dt.accent, background: `color-mix(in srgb, ${dt.accent} 16%, transparent)` },
              }, icon(dt.icon)),
              h('span', {},
                h('div', { class: 'ir-dt-option-name', text: dt.name }),
                h('div', { class: 'ir-dt-option-hint', text: dt.hint }),
              ),
            ),
            isSel ? icon('mdi:check') : null,
          ));
        }
      }
    };

    pop.append(h('div', { class: 'ir-dt-search-wrap' }, icon('mdi:magnify'), searchInput), listEl);
    renderOptions('');

    const onOutside = (e) => {
      if (!e.composedPath().includes(pop) && !e.composedPath().includes(trigger)) {
        this._closeDeviceTypePopover();
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this._closeDeviceTypePopover();
        trigger.focus();
      }
    };
    document.addEventListener('click', onOutside, true);
    dialogEl.addEventListener('keydown', onKey, true);

    trigger.setAttribute('aria-expanded', 'true');
    dialogEl.append(pop);
    if (!this._isCompactViewport()) searchInput.focus();

    this._activePopover = {
      el: pop,
      trigger,
      cleanup: () => {
        trigger.setAttribute('aria-expanded', 'false');
        document.removeEventListener('click', onOutside, true);
        dialogEl.removeEventListener('keydown', onKey, true);
      },
    };
  }

  // -------------------------------------------------------------------------
  // Home Assistant Room / Area Autocomplete Input (pulls real HA rooms as you
  // type without ever recreating the input element or dismissing iOS keyboard)
  // -------------------------------------------------------------------------

  _createRoomInput(dialogEl, initialValue, onChange) {
    const { h, clear, icon } = this._ui;
    let pop = null;
    let outsideCleanup = null;

    const closePop = () => {
      if (outsideCleanup) { outsideCleanup(); outsideCleanup = null; }
      if (pop) { pop.remove(); pop = null; }
      this._roomPopups.delete(closePop);
      input.setAttribute('aria-expanded', 'false');
    };

    const input = h('input', {
      class: 'ir-input',
      type: 'text',
      value: initialValue || '',
      placeholder: 'Select or type a room…',
      attrs: { autocomplete: 'off', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false' },
    });

    const positionPop = () => {
      if (!pop) return;
      const rect = input.getBoundingClientRect();
      const vh = window.visualViewport?.height || window.innerHeight;
      const popW = Math.min(Math.max(rect.width, 220), window.innerWidth - 20);
      const spaceBelow = vh - rect.bottom - 12;
      pop.style.left = `${Math.max(10, Math.min(rect.left, window.innerWidth - popW - 10))}px`;
      pop.style.width = `${popW}px`;
      pop.style.maxHeight = `${Math.min(220, Math.max(120, spaceBelow >= 130 ? spaceBelow : rect.top - 16))}px`;
      pop.style.top = spaceBelow >= 130 ? `${rect.bottom + 4}px` : `${Math.max(10, rect.top - Math.min(220, rect.top - 16) - 4)}px`;
    };

    const renderSuggestions = () => {
      const q = input.value.trim().toLowerCase();
      const areas = this._areas || [];
      const matches = (q
        ? [
            ...areas.filter((a) => a.toLowerCase().startsWith(q)),
            ...areas.filter((a) => !a.toLowerCase().startsWith(q) && a.toLowerCase().includes(q)),
          ]
        : areas
      );
      if (!matches.length) {
        closePop();
        return;
      }

      if (!pop) {
        pop = h('div', { class: 'ir-dt-popover', attrs: { role: 'listbox', 'aria-label': 'Home Assistant rooms' } });
        dialogEl.append(pop);
        this._roomPopups.add(closePop);
        const onOut = (e) => {
          if (!input.isConnected || (!e.composedPath().includes(input) && pop && !e.composedPath().includes(pop))) {
            closePop();
          }
        };
        document.addEventListener('pointerdown', onOut, true);
        outsideCleanup = () => document.removeEventListener('pointerdown', onOut, true);
      }

      positionPop();
      clear(pop);
      const list = h('div', { class: 'ir-dt-list' });
      for (const areaName of matches.slice(0, 12)) {
        const isSel = areaName.toLowerCase() === q;
        list.append(
          h('button', {
            type: 'button',
            class: 'ir-dt-option',
            dataset: { selected: String(isSel) },
            attrs: { role: 'option', 'aria-selected': String(isSel) },
            on: {
              pointerdown: (ev) => ev.preventDefault(),
              click: (ev) => {
                ev.stopPropagation();
                input.value = areaName;
                onChange(areaName);
                closePop();
              },
            },
          },
            h('span', { class: 'ir-dt-option-l' },
              icon('mdi:home-outline'),
              h('span', { class: 'ir-dt-option-name', text: areaName }),
            ),
            isSel ? icon('mdi:check') : null,
          ),
        );
      }
      pop.append(list);
      input.setAttribute('aria-expanded', 'true');
    };

    input.addEventListener('focus', () => renderSuggestions());
    input.addEventListener('blur', () => closePop());
    input.addEventListener('input', () => {
      onChange(input.value);
      renderSuggestions();
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && pop) {
        ev.stopPropagation();
        closePop();
      }
    });

    return input;
  }

  // -------------------------------------------------------------------------
  // Smart plug link: real on/off, power use, heat level, guaranteed off
  // -------------------------------------------------------------------------

  _buildPlugField(draft, onChange) {
    const { h } = this._ui;
    const liveWatts = (eid) => {
      const st = eid ? this._hass?.states?.[eid] : null;
      const num = st ? Number(st.state) : NaN;
      return Number.isFinite(num) ? `${num < 10 ? num.toFixed(1) : Math.round(num)} W now` : '';
    };
    const sel = h('select', {
      class: 'ir-select',
      on: { change: (ev) => { draft.plug_entity_id = ev.target.value; onChange(); } },
    });
    const none = h('option', { value: '', text: 'None' });
    if (!draft.plug_entity_id) none.selected = true;
    sel.append(none);
    const known = new Set();
    for (const plug of this._plugs) {
      known.add(plug.entity_id);
      const usedBy = this._remotes.find((r) => r.id !== draft.id && r.plug_entity_id === plug.entity_id);
      const extra = [liveWatts(plug.power_entity_id), usedBy ? `used by ${usedBy.name}` : ''].filter(Boolean).join(', ');
      const o = h('option', { value: plug.entity_id, text: extra ? `${plug.name} (${extra})` : plug.name });
      if (plug.entity_id === draft.plug_entity_id) o.selected = true;
      sel.append(o);
    }
    if (draft.plug_entity_id && !known.has(draft.plug_entity_id)) {
      const o = h('option', { value: draft.plug_entity_id, text: `${draft.plug_entity_id} (not found)` });
      o.selected = true;
      sel.append(o);
    }
    const hint = draft.device_type === 'oil_heater'
      ? 'Shows real on/off, power use and the heat level (600 / 900 / 1500 W, ECO).'
      : 'Shows real on/off and power use from the plug.';
    return h('div', { class: 'ir-field' },
      h('label', { class: 'ir-label', text: 'Smart plug' }),
      sel,
      h('div', { class: 'ui-meta', text: hint }),
      draft.plug_entity_id
        ? h('div', { class: 'ir-toggle-row' },
          h('span', { class: 'ui-meta', text: 'Turning off also cuts power at the plug' }),
          h('input', {
            type: 'checkbox',
            class: 'ui-switch',
            checked: draft.plug_cuts_power !== false,
            attrs: { role: 'switch' },
            on: { change: (ev) => { draft.plug_cuts_power = ev.target.checked; } },
          }),
        )
        : null,
    );
  }

  // -------------------------------------------------------------------------
  // Shared Visual / Smart Image Appearance Control
  // -------------------------------------------------------------------------

  _buildAppearanceControl(draft, onChange, onError) {
    const { h, icon, createSegmented, toast } = this._ui;
    const mode = draft.visual_mode || 'svg';

    const modeSeg = createSegmented('Card visual', [
      ['svg', 'SVG art'],
      ['image', 'Photo'],
      ['none', 'None'],
    ], mode, (nextMode) => {
      draft.visual_mode = nextMode;
      onChange();
    });

    const box = h('div', { class: 'ir-visual-box' },
      h('div', { class: 'ir-toggle-row' },
        h('span', { class: 'ir-label', text: 'Device visual' }),
        modeSeg.el,
      ),
    );

    if (mode === 'image') {
      const fileInput = h('input', {
        type: 'file',
        accept: 'image/png,image/jpeg,image/webp,image/gif',
        hidden: true,
        on: {
          change: async (ev) => {
            const file = ev.target.files?.[0];
            if (file) await handleFile(file);
            fileInput.value = '';
          },
        },
      });

      const handleFile = async (file) => {
        try {
          const processed = await this._art.processUploadedImage(file);
          draft.custom_image = processed.dataUrl;
          draft.visual_mode = 'image';
          draft.image_fit = processed.suggestedFit;
          draft._imgMeta = `${processed.width} × ${processed.height}, ${fmtKb(processed.bytes)}`;
          toast(this, `Optimized image (${draft._imgMeta})`);
          onChange();
        } catch (err) {
          onError?.(err?.message || 'Could not process image.');
        }
      };

      box.append(fileInput);

      if (draft.custom_image) {
        const fitSeg = createSegmented('Image fit', [
          ['contain', 'Fit cleanly'],
          ['cover', 'Fill frame'],
        ], draft.image_fit || 'contain', (val) => {
          draft.image_fit = val;
          onChange();
        });

        box.append(
          h('div', { class: 'ir-img-ready' },
            h('div', { style: { display: 'flex', 'align-items': 'center', gap: '10px', 'min-width': '0' } },
              h('img', { class: 'ir-img-thumb', src: draft.custom_image, attrs: { alt: 'Imported preview' } }),
              h('div', {},
                h('div', { style: { 'font-size': '13px', 'font-weight': '600' }, text: 'Custom photo ready' }),
                h('div', { class: 'ui-meta', text: draft._imgMeta || 'Auto-resized for card stage' }),
              ),
            ),
            h('div', { class: 'ir-row-actions' },
              h('button', { class: 'ir-mini-btn', type: 'button', on: { click: () => fileInput.click() } }, icon('mdi:image-edit-outline'), 'Replace'),
              h('button', {
                class: 'ir-mini-btn danger',
                type: 'button',
                on: { click: () => { draft.custom_image = ''; draft.visual_mode = 'svg'; delete draft._imgMeta; onChange(); } },
              }, icon('mdi:delete-outline')),
            ),
          ),
          h('div', { class: 'ir-toggle-row' }, h('span', { class: 'ui-meta', text: 'Framing' }), fitSeg.el),
        );
      } else {
        const drop = h('button', {
          type: 'button',
          class: 'ir-upload-drop',
          on: {
            click: () => fileInput.click(),
            dragover: (ev) => { ev.preventDefault(); drop.dataset.drag = 'true'; },
            dragleave: () => { drop.dataset.drag = 'false'; },
            drop: async (ev) => {
              ev.preventDefault();
              drop.dataset.drag = 'false';
              const file = ev.dataTransfer?.files?.[0];
              if (file) await handleFile(file);
            },
          },
        },
          icon('mdi:image-plus-outline'),
          h('div', { style: { 'font-size': '13.5px', 'font-weight': '600' }, text: 'Import device photo or cutout' }),
          h('div', { class: 'ui-meta', text: 'PNG, JPG, or WebP — auto-resized and trimmed to fit cleanly' }),
        );
        box.append(drop);
      }
    }

    return box;
  }

  // -------------------------------------------------------------------------
  // Faceted IR Code Library Browser Component (used inside Manual Builder)
  // -------------------------------------------------------------------------

  async _queryLibraryBrowser(state, renderFn) {
    if (!this._hass) return;
    const seq = (state._reqSeq || 0) + 1;
    state._reqSeq = seq;
    state.loading = true;
    state.error = '';
    renderFn();
    try {
      const res = await this._hass.callWS({
        type: 'rf_dashboard/ir/library/browse',
        device_type: state.deviceType === 'all' ? null : state.deviceType,
        brand: state.brand === 'all' ? null : state.brand,
        query: state.query || null,
        source: state.source === 'all' ? null : state.source,
        limit: 40,
        offset: 0,
      });
      if (state._reqSeq !== seq) return;
      state.result = res;
      state.loading = false;
    } catch (err) {
      if (state._reqSeq !== seq) return;
      state.loading = false;
      state.error = err?.message || 'Could not search IR library.';
    }
    renderFn();
  }

  async _openLibraryDeviceDetail(state, deviceId, renderFn) {
    state.detailLoading = true;
    state.error = '';
    renderFn();
    try {
      const res = await this._hass.callWS({ type: 'rf_dashboard/ir/library/device', device_id: deviceId });
      const dev = res?.device || null;
      state.selectedDevice = dev;
      state.checkedIds = new Set((dev?.buttons || []).map((b) => b.id));
      state.detailLoading = false;
    } catch (err) {
      state.detailLoading = false;
      state.error = err?.message || 'Could not load remote codes.';
    }
    renderFn();
  }

  _renderLibraryBrowser(libState, bridge, { onImport, onInstalled }) {
    const { h, clear, icon, toast } = this._ui;
    const panel = h('div', { class: 'ir-lib-panel' });

    // If local database isn't synced yet, offer a crisp one-click install right here
    if (this._libStatus && !this._libStatus.installed) {
      const renderInstall = () => {
        clear(panel);
        if (libState.error) panel.append(h('div', { class: 'ir-error-banner', text: libState.error }));
        panel.append(
          h('div', { class: 'ir-listen-box' },
            icon('mdi:database-arrow-down-outline'),
            h('div', { style: { 'font-weight': '600', 'font-size': '15px' }, text: 'Local IR code library is not installed yet' }),
            h('p', {
              class: 'ui-sub',
              text: 'Download Flipper-IRDB and SmartIR (~9,000+ remotes) onto your Home Assistant server once. After that, browsing is instant and updates run automatically.',
            }),
            h('button', {
              class: 'ui-btn ui-btn-primary',
              type: 'button',
              disabled: libState.syncing,
              on: {
                click: async () => {
                  libState.syncing = true;
                  libState.error = '';
                  renderInstall();
                  try {
                    this._libStatus = await this._hass.callWS({ type: 'rf_dashboard/ir/library/sync', force: false });
                    toast(this, `Installed ${fmtCount(this._libStatus.total_devices)} IR remotes locally`);
                    libState.syncing = false;
                    onInstalled?.();
                    return;
                  } catch (err) {
                    libState.error = err?.message || 'Library download failed.';
                  }
                  libState.syncing = false;
                  renderInstall();
                },
              },
            }, icon('mdi:download'), libState.syncing ? 'Downloading IR database…' : 'Install IR code library'),
          ),
        );
      };
      renderInstall();
      return panel;
    }

    // Persistent search bar: stays mounted across queries so typing NEVER
    // destroys the input element or dismisses the iOS/Android software keyboard!
    const errorSlot = h('div', { hidden: true });
    const clearBtn = h('button', {
      class: 'ir-close-btn',
      type: 'button',
      hidden: !libState.query,
      attrs: { 'aria-label': 'Clear search' },
      style: { width: '28px', height: '28px' },
    }, icon('mdi:close'));

    const searchInput = h('input', {
      class: 'ir-search-input',
      type: 'search',
      value: libState.query || '',
      placeholder: 'Search brand or model (e.g. Dreo, Samsung, LG, Sony)…',
      attrs: { autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' },
    });

    const searchWrap = h('div', { class: 'ir-search-bar' },
      icon('mdi:magnify'),
      searchInput,
      clearBtn,
    );

    const resultsSlot = h('div', { style: { display: 'flex', 'flex-direction': 'column', gap: '12px', 'min-width': '0' } });
    panel.append(errorSlot, searchWrap, resultsSlot);

    const renderResults = () => {
      if (!panel.isConnected && !resultsSlot.parentNode) return;
      clear(errorSlot);
      if (libState.error) {
        errorSlot.hidden = false;
        errorSlot.append(h('div', { class: 'ir-error-banner', text: libState.error }));
      } else {
        errorSlot.hidden = true;
      }

      clear(resultsSlot);

      // Detail view for a selected remote model (Test live before importing!)
      if (libState.selectedDevice) {
        searchWrap.hidden = true;
        const dev = libState.selectedDevice;
        const dt = this._deviceTypeById(dev.device_type);
        const checkedCount = libState.checkedIds?.size || 0;

        const btnGrid = h('div', { class: 'ir-lib-btn-grid' });
        for (const b of dev.buttons || []) {
          const isChecked = libState.checkedIds.has(b.id);
          const cb = h('input', {
            type: 'checkbox',
            checked: isChecked,
            on: {
              change: (ev) => {
                if (ev.target.checked) libState.checkedIds.add(b.id);
                else libState.checkedIds.delete(b.id);
                renderResults();
              },
            },
          });
          btnGrid.append(
            h('div', { class: 'ir-lib-key-item', dataset: { checked: String(isChecked) } },
              h('label', { class: 'ir-lib-key-l' },
                cb,
                icon(b.icon || 'mdi:gesture-tap-button'),
                h('span', { class: 'ir-lib-key-lbl', text: b.label, title: `${b.label} (${b.protocol})` }),
              ),
              h('button', {
                class: 'ir-mini-btn',
                type: 'button',
                disabled: !bridge?.online,
                title: bridge?.online ? `Test ${b.label} on ${bridge.name}` : 'IR bridge offline',
                on: {
                  click: async () => {
                    try {
                      await this._hass.callWS({
                        type: 'rf_dashboard/ir/send',
                        bridge_id: bridge.bridge_id,
                        signal: b.signal,
                      });
                      toast(this, `Tested ${b.label} via ${bridge.name}`);
                    } catch (err) {
                      libState.error = err?.message || `Could not test ${b.label}`;
                      renderResults();
                    }
                  },
                },
              }, icon('mdi:send'), 'Test'),
            ),
          );
        }

        resultsSlot.append(
          h('div', { class: 'ir-lib-detail' },
            h('div', { class: 'ir-row-actions', style: { 'justify-content': 'space-between' } },
              h('button', {
                class: 'ir-mini-btn',
                type: 'button',
                on: { click: () => { libState.selectedDevice = null; renderResults(); } },
              }, icon('mdi:arrow-left'), 'Back to results'),
              h('span', { class: 'ir-pill muted', text: SOURCE_LABELS[dev.source] || dev.source }),
            ),
            h('div', { style: { display: 'flex', 'align-items': 'center', gap: '10px' } },
              h('span', {
                class: 'ir-dt-ic',
                style: { color: dt.accent, background: `color-mix(in srgb, ${dt.accent} 16%, transparent)` },
              }, icon(dt.icon)),
              h('div', { style: { 'min-width': '0' } },
                h('div', { style: { 'font-size': '15.5px', 'font-weight': '600' }, text: `${dev.brand} ${dev.model}` }),
                h('div', { class: 'ui-meta', text: `${dev.buttons.length} buttons — test any button live before importing` }),
              ),
            ),
            h('div', { class: 'ir-row-actions', style: { 'justify-content': 'space-between' } },
              h('div', { class: 'ir-row-actions' },
                h('button', {
                  class: 'ir-mini-btn',
                  type: 'button',
                  on: { click: () => { libState.checkedIds = new Set(dev.buttons.map((b) => b.id)); renderResults(); } },
                }, 'Select all'),
                h('button', {
                  class: 'ir-mini-btn',
                  type: 'button',
                  on: { click: () => { libState.checkedIds = new Set(); renderResults(); } },
                }, 'Clear'),
              ),
              h('span', { class: 'ui-meta', text: `${checkedCount} selected` }),
            ),
            btnGrid,
            h('div', { class: 'ir-row-actions', style: { 'justify-content': 'flex-end' } },
              h('button', {
                class: 'ui-btn',
                type: 'button',
                disabled: checkedCount === 0,
                on: {
                  click: () => onImport(dev, dev.buttons.filter((b) => libState.checkedIds.has(b.id)), 'append'),
                },
              }, 'Append to buttons'),
              h('button', {
                class: 'ui-btn ui-btn-primary',
                type: 'button',
                disabled: checkedCount === 0,
                on: {
                  click: () => onImport(dev, dev.buttons.filter((b) => libState.checkedIds.has(b.id)), 'replace'),
                },
              }, icon('mdi:download'), `Import ${checkedCount} button${checkedCount === 1 ? '' : 's'}`),
            ),
          ),
        );
        return;
      }

      searchWrap.hidden = false;
      const res = libState.result;

      // Device Type Filter Chips
      const dtChips = h('div', { class: 'ir-chip-rail', attrs: { role: 'group', 'aria-label': 'Filter by device type' } });
      dtChips.append(
        h('button', {
          type: 'button',
          class: 'ir-filter-chip',
          dataset: { active: String(libState.deviceType === 'all') },
          on: {
            click: () => {
              libState.deviceType = 'all';
              libState.brand = 'all';
              this._queryLibraryBrowser(libState, renderResults);
            },
          },
        }, 'All types'),
      );
      for (const row of (res?.device_types || [])) {
        const dt = this._deviceTypeById(row.id);
        dtChips.append(
          h('button', {
            type: 'button',
            class: 'ir-filter-chip',
            dataset: { active: String(libState.deviceType === row.id) },
            on: {
              click: () => {
                libState.deviceType = libState.deviceType === row.id ? 'all' : row.id;
                libState.brand = 'all';
                this._queryLibraryBrowser(libState, renderResults);
              },
            },
          }, icon(dt.icon), dt.name.split('/')[0].trim(), h('span', { class: 'ir-chip-cnt', text: fmtCount(row.count) })),
        );
      }
      resultsSlot.append(h('div', { class: 'ir-chip-section' }, h('span', { class: 'ir-label', text: 'Category' }), dtChips));

      // Brand Filter Chips
      if ((res?.brands || []).length > 0) {
        const brandChips = h('div', { class: 'ir-chip-rail', attrs: { role: 'group', 'aria-label': 'Filter by brand' } });
        brandChips.append(
          h('button', {
            type: 'button',
            class: 'ir-filter-chip',
            dataset: { active: String(libState.brand === 'all') },
            on: { click: () => { libState.brand = 'all'; this._queryLibraryBrowser(libState, renderResults); } },
          }, 'All brands'),
        );
        for (const bRow of res.brands) {
          brandChips.append(
            h('button', {
              type: 'button',
              class: 'ir-filter-chip',
              dataset: { active: String(libState.brand.toLowerCase() === bRow.brand.toLowerCase()) },
              on: {
                click: () => {
                  libState.brand = libState.brand.toLowerCase() === bRow.brand.toLowerCase() ? 'all' : bRow.brand;
                  this._queryLibraryBrowser(libState, renderResults);
                },
              },
            }, bRow.brand, h('span', { class: 'ir-chip-cnt', text: fmtCount(bRow.count) })),
          );
        }
        resultsSlot.append(h('div', { class: 'ir-chip-section' }, h('span', { class: 'ir-label', text: 'Brand' }), brandChips));
      }

      // Results summary + list
      if (libState.loading || libState.detailLoading) {
        resultsSlot.append(h('p', { class: 'ui-empty', text: libState.detailLoading ? 'Loading IR codes…' : 'Searching local IR library…' }));
      } else if (!res || (res.items || []).length === 0) {
        resultsSlot.append(h('p', { class: 'ui-empty', text: 'No matching remotes in your local IR library. Try clearing a filter or uploading a custom .ir file in IR library settings.' }));
      } else {
        resultsSlot.append(
          h('div', { class: 'ir-row-actions', style: { 'justify-content': 'space-between' } },
            h('span', { class: 'ui-meta', text: `Showing ${res.items.length} of ${fmtCount(res.total)} matching remotes` }),
            h('button', {
              class: 'ir-mini-btn',
              type: 'button',
              on: { click: () => this._openLibrarySettings() },
            }, icon('mdi:database-cog-outline'), 'Manage / upload'),
          ),
        );
        const list = h('div', { class: 'ir-lib-list' });
        for (const item of res.items) {
          const dt = this._deviceTypeById(item.device_type);
          list.append(
            h('button', {
              type: 'button',
              class: 'ir-lib-row',
              on: { click: () => this._openLibraryDeviceDetail(libState, item.id, renderResults) },
            },
              h('span', { class: 'ir-lib-row-l' },
                h('span', {
                  class: 'ir-dt-option-ic',
                  style: { color: dt.accent, background: `color-mix(in srgb, ${dt.accent} 16%, transparent)` },
                }, icon(dt.icon)),
                h('span', { class: 'ir-lib-row-text' },
                  h('div', { class: 'ir-lib-model', text: `${item.brand} ${item.model}` }),
                  h('div', { class: 'ir-lib-meta' },
                    h('span', { text: dt.name.split('/')[0].trim() }),
                    h('span', { text: SOURCE_LABELS[item.source] || item.source }),
                  ),
                ),
              ),
              h('span', { class: 'ir-lib-row-r' },
                h('span', { text: `${item.button_count} keys` }),
                icon('mdi:chevron-right'),
              ),
            ),
          );
        }
        resultsSlot.append(list);
      }
    };

    searchInput.addEventListener('input', (ev) => {
      libState.query = ev.target.value;
      clearBtn.hidden = !libState.query;
      clearTimeout(this._browseTimer);
      this._browseTimer = setTimeout(() => this._queryLibraryBrowser(libState, renderResults), 200);
    });
    searchInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        clearTimeout(this._browseTimer);
        this._queryLibraryBrowser(libState, renderResults);
      }
    });
    clearBtn.addEventListener('click', () => {
      libState.query = '';
      searchInput.value = '';
      clearBtn.hidden = true;
      searchInput.focus();
      clearTimeout(this._browseTimer);
      this._queryLibraryBrowser(libState, renderResults);
    });

    if (!libState.result && !libState.loading) {
      this._queryLibraryBrowser(libState, renderResults);
    } else {
      renderResults();
    }

    return panel;
  }

  // -------------------------------------------------------------------------
  // IR Library Settings & Custom Code Upload Modal
  // -------------------------------------------------------------------------

  async _openLibrarySettings() {
    this._libSettings = {
      loading: true,
      syncing: false,
      error: '',
      uploadBrand: '',
      uploadModel: '',
      uploadDeviceType: 'custom',
      uploadFilename: '',
      uploadText: '',
      uploading: false,
    };
    this._renderLibrarySettings();
    if (!this._libDlg.open) this._libDlg.showModal();
    try {
      this._libStatus = await this._hass.callWS({ type: 'rf_dashboard/ir/library/status' });
    } catch (err) {
      this._libSettings.error = err?.message || 'Could not load IR library status.';
    }
    this._libSettings.loading = false;
    this._renderLibrarySettings();
  }

  _renderLibrarySettings() {
    const ls = this._libSettings;
    if (!ls || !this._ui) return;
    const { h, icon, chip, createSegmented, toast } = this._ui;
    const dlg = this._libDlg;
    const prevScroll = dlg.querySelector('.ir-dlg-body')?.scrollTop || 0;
    this._closeDeviceTypePopover();

    const status = this._libStatus;

    const head = h('div', { class: 'ir-dlg-head' },
      h('div', { class: 'ir-dlg-head-l' }, icon('mdi:database-cog-outline'), h('h2', { class: 'ir-dlg-title', text: 'IR code library' })),
      h('button', { class: 'ir-close-btn', type: 'button', on: { click: () => dlg.close() } }, icon('mdi:close')),
    );

    const body = h('div', { class: 'ir-dlg-body' });
    if (ls.error) body.append(h('div', { class: 'ir-error-banner', text: ls.error }));

    if (ls.loading && !status) {
      body.append(h('p', { class: 'ui-empty', text: 'Checking local IR code database…' }));
    } else {
      const totalDev = status?.total_devices || 0;
      const totalBtn = status?.total_buttons || 0;

      // Summary + Check Updates
      body.append(
        h('div', { class: 'ir-src-card' },
          h('div', { class: 'ir-src-top' },
            h('div', {},
              h('div', { style: { 'font-size': '15px', 'font-weight': '600' }, text: totalDev ? `${fmtCount(totalDev)} remotes stored locally` : 'No IR library installed yet' }),
              h('div', { class: 'ui-meta', text: totalDev ? `${fmtCount(totalBtn)} IR button codes ready for offline search & import` : 'Install Flipper-IRDB + SmartIR once onto your Home Assistant server.' }),
            ),
            h('button', {
              class: 'ui-btn ui-btn-primary',
              type: 'button',
              disabled: ls.syncing,
              on: {
                click: async () => {
                  ls.syncing = true;
                  ls.error = '';
                  this._renderLibrarySettings();
                  try {
                    this._libStatus = await this._hass.callWS({ type: 'rf_dashboard/ir/library/sync', force: false });
                    const updated = (this._libStatus.sync_results || []).some((r) => r.updated);
                    toast(this, updated
                      ? `Updated IR library (${fmtCount(this._libStatus.total_devices)} remotes)`
                      : 'IR code library is already up to date');
                    this._renderMain();
                  } catch (err) {
                    ls.error = err?.message || 'Update check failed.';
                  }
                  ls.syncing = false;
                  this._renderLibrarySettings();
                },
              },
            }, icon('mdi:refresh'), ls.syncing ? 'Checking…' : (totalDev ? 'Check for updates' : 'Install now')),
          ),
          h('div', { class: 'ir-toggle-row' },
            h('span', { class: 'ui-sub', text: 'Automatic update check' }),
            createSegmented('Auto update schedule', [
              ['daily', 'Daily'],
              ['weekly', 'Weekly'],
              ['manual', 'Manual'],
            ], status?.auto_update || 'weekly', async (val) => {
              try {
                await this._hass.callWS({ type: 'rf_dashboard/ir/library/settings', auto_update: val });
                if (this._libStatus) this._libStatus.auto_update = val;
                toast(this, `Auto-update set to ${val}`);
              } catch (err) {
                ls.error = err?.message || 'Could not update schedule.';
                this._renderLibrarySettings();
              }
            }).el,
          ),
        ),
      );

      // Upstream Repositories
      for (const src of status?.sources || []) {
        const lvl = src.status === 'error' ? 'down' : (src.device_count > 0 ? 'ok' : 'unknown');
        const word = src.status === 'error' ? 'Error' : (src.device_count > 0 ? `${fmtCount(src.device_count)} remotes` : 'Not installed');
        body.append(
          h('div', { class: 'ir-src-card' },
            h('div', { class: 'ir-src-top' },
              h('div', {},
                h('div', { style: { 'font-weight': '600', 'font-size': '14px' }, text: src.name }),
                h('div', { class: 'ui-meta', text: src.repo }),
              ),
              chip(lvl, word),
            ),
            h('div', { class: 'ui-meta', text: src.description }),
            h('div', { class: 'ui-meta', text: `Last checked: ${fmtShortDate(src.last_checked)}${src.commit_sha ? ` · ${src.commit_sha}` : ''}` }),
            src.error ? h('div', { class: 'ir-error-banner', text: src.error }) : null,
          ),
        );
      }

      // Upload Custom IR Codes
      const fileInput = h('input', {
        type: 'file',
        accept: '.ir,.json,.txt',
        hidden: true,
        on: {
          change: async (ev) => {
            const file = ev.target.files?.[0];
            if (!file) return;
            ls.uploadFilename = file.name;
            ls.uploadText = await file.text();
            if (!ls.uploadModel) ls.uploadModel = file.name.replace(/\.(ir|json|txt)$/i, '').replace(/[_-]+/g, ' ');
            fileInput.value = '';
            this._renderLibrarySettings();
          },
        },
      });

      const dtPick = this._createDeviceTypePicker(dlg, ls.uploadDeviceType, (dt) => {
        ls.uploadDeviceType = dt.id;
        this._renderLibrarySettings();
      });

      body.append(
        h('div', { class: 'ir-src-card' },
          h('div', { style: { 'font-weight': '600', 'font-size': '14.5px' }, text: 'Upload custom IR codes' }),
          h('p', { class: 'ui-meta', text: 'Import a Flipper Zero (.ir), SmartIR (.json), or RF Dashboard remote file into your local library.' }),
          fileInput,
          h('button', { class: 'ir-upload-drop', type: 'button', on: { click: () => fileInput.click() } },
            icon('mdi:file-upload-outline'),
            h('div', { style: { 'font-size': '13.5px', 'font-weight': '600' }, text: ls.uploadFilename ? `Loaded ${ls.uploadFilename}` : 'Choose .ir or .json file' }),
            h('div', { class: 'ui-meta', text: 'Saved permanently on Home Assistant — preserved across library updates' }),
          ),
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Device type' }), dtPick),
          h('div', { class: 'ir-field-grid' },
            h('div', { class: 'ir-field' },
              h('label', { class: 'ir-label', text: 'Brand' }),
              h('input', { class: 'ir-input', type: 'text', value: ls.uploadBrand, placeholder: 'e.g. Dreo', on: { input: (ev) => { ls.uploadBrand = ev.target.value; } } }),
            ),
            h('div', { class: 'ir-field' },
              h('label', { class: 'ir-label', text: 'Model' }),
              h('input', { class: 'ir-input', type: 'text', value: ls.uploadModel, placeholder: 'e.g. Oil Heater OH310', on: { input: (ev) => { ls.uploadModel = ev.target.value; } } }),
            ),
          ),
          h('div', { class: 'ir-field' },
            h('label', { class: 'ir-label', text: 'Or paste Flipper .ir / SmartIR JSON content' }),
            h('textarea', {
              class: 'ir-textarea',
              rows: 3,
              value: ls.uploadText,
              placeholder: 'Filetype: IR signals file\nVersion: 1\nname: Power\ntype: parsed\nprotocol: NEC\naddress: 04 00 00 00\ncommand: 08 00 00 00',
              on: { input: (ev) => { ls.uploadText = ev.target.value; } },
            }),
          ),
          h('div', { class: 'ir-row-actions', style: { 'justify-content': 'flex-end' } },
            h('button', {
              class: 'ui-btn ui-btn-primary',
              type: 'button',
              disabled: ls.uploading || !ls.uploadText.trim(),
              on: {
                click: async () => {
                  ls.uploading = true;
                  ls.error = '';
                  this._renderLibrarySettings();
                  try {
                    const res = await this._hass.callWS({
                      type: 'rf_dashboard/ir/library/upload',
                      brand: ls.uploadBrand,
                      model: ls.uploadModel,
                      device_type: ls.uploadDeviceType,
                      filename: ls.uploadFilename || 'custom.ir',
                      content: ls.uploadText,
                    });
                    toast(this, `Added ${res.device.brand} ${res.device.model} (${res.device.button_count} buttons)`);
                    ls.uploadBrand = '';
                    ls.uploadModel = '';
                    ls.uploadFilename = '';
                    ls.uploadText = '';
                    this._libStatus = await this._hass.callWS({ type: 'rf_dashboard/ir/library/status' });
                  } catch (err) {
                    ls.error = err?.message || 'Could not parse uploaded IR file.';
                  }
                  ls.uploading = false;
                  this._renderLibrarySettings();
                },
              },
            }, icon('mdi:upload'), ls.uploading ? 'Saving…' : 'Save to library'),
          ),
        ),
      );

      // List of custom uploaded entries
      if ((status?.custom_devices || []).length > 0) {
        const custList = h('div', { class: 'ir-lib-list' });
        for (const c of status.custom_devices) {
          custList.append(
            h('div', { class: 'ir-lib-row', style: { cursor: 'default' } },
              h('div', { class: 'ir-lib-row-text' },
                h('div', { class: 'ir-lib-model', text: `${c.brand} ${c.model}` }),
                h('div', { class: 'ir-lib-meta', text: `${c.button_count} buttons` }),
              ),
              h('button', {
                class: 'ir-mini-btn icon-only danger',
                type: 'button',
                title: 'Delete custom entry',
                on: {
                  click: async () => {
                    await this._hass.callWS({ type: 'rf_dashboard/ir/library/delete_custom', device_id: c.id });
                    this._libStatus = await this._hass.callWS({ type: 'rf_dashboard/ir/library/status' });
                    this._renderLibrarySettings();
                  },
                },
              }, icon('mdi:delete-outline')),
            ),
          );
        }
        body.append(h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Your uploaded IR profiles' }), custList));
      }
    }

    const foot = h('div', { class: 'ir-dlg-foot' },
      h('span', { class: 'ui-meta', text: 'Stored locally in /config/rf_dashboard_irdb' }),
      h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Done'),
    );
    dlg.replaceChildren(head, body, foot);
    if (prevScroll > 0) body.scrollTop = prevScroll;
  }

  // -------------------------------------------------------------------------
  // Main Dashboard Rendering
  // -------------------------------------------------------------------------

  _renderMain() {
    if (!this._ui || !this._verdict) return;
    const { h, clear, icon, lamp, chip, createSegmented } = this._ui;

    clear(this._errorHost);
    if (this._loadError) {
      this._errorHost.hidden = false;
      this._errorHost.append(h('div', { class: 'ir-error-banner', text: this._loadError }));
    } else {
      this._errorHost.hidden = true;
    }

    const onlineBridges = this._bridges.filter((b) => b.online);
    const deployedRemotes = this._remotes.filter((r) => r.deployed !== false);
    const draftRemotes = this._remotes.filter((r) => r.deployed === false);
    const libCount = this._libStatus?.total_devices || 0;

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
        : 'ready to teach or import your first remote';
      const libWord = libCount ? `, ${fmtCount(libCount)} IR library remotes cached locally` : '';
      this._verdict.set({
        level: onlineBridges.length < this._bridges.length ? 'watch' : 'ok',
        title: onlineBridges.length < this._bridges.length ? 'Some IR bridges offline' : 'IR ready',
        body: `${bWord}, ${rWord}${libWord}.`,
      });
    }

    // Bridges module (skip rebuild if unchanged; atomic replaceChildren avoids scroll collapse)
    this._bridgesCount.textContent = this._bridges.length ? `${this._bridges.length} discovered` : '';
    const bridgesKey = JSON.stringify({
      loading: this._loading,
      filterBridge: this._filterBridge,
      bridges: this._bridges,
      counts: this._bridges.map((b) => this._remotes.filter((r) => r.bridge_id === b.bridge_id).length),
    });
    if (bridgesKey !== this._lastBridgesKey) {
      this._lastBridgesKey = bridgesKey;
      if (!this._bridges.length && !this._loading) {
        this._bridgesBody.replaceChildren(h('p', {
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

          grid.append(h('div', {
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
                  ? h('button', { class: 'ir-mini-btn', type: 'button', disabled: !b.online, on: { click: () => this._openSniffer(b) } }, icon('mdi:radar'), 'Test learn')
                  : null,
                h('button', { class: 'ir-mini-btn active', type: 'button', on: { click: () => this._openWizard({ bridgeId: b.bridge_id }) } }, icon('mdi:plus'), 'Add device'),
              ),
            ),
          ));
        }
        this._bridgesBody.replaceChildren(grid);
      } else {
        this._bridgesBody.replaceChildren();
      }
    }

    // Virtual Remotes filters (only rebuild when counts/bridges/active filter change)
    this._remotesCount.textContent = this._remotes.length ? `${deployedRemotes.length} deployed${draftRemotes.length ? `, ${draftRemotes.length} draft` : ''}` : '';
    const filterKey = JSON.stringify([
      this._remotes.length,
      deployedRemotes.length,
      draftRemotes.length,
      this._filterStatus,
      this._filterBridge,
      this._bridges.map((b) => [b.bridge_id, b.area || b.name]),
    ]);
    if (filterKey !== this._lastFilterKey) {
      this._lastFilterKey = filterKey;
      const filterNodes = [];
      if (this._remotes.length > 0) {
        if (draftRemotes.length > 0) {
          const seg = createSegmented('Filter remotes', [
            ['all', `All (${this._remotes.length})`],
            ['deployed', `Deployed (${deployedRemotes.length})`],
            ['drafts', `Drafts (${draftRemotes.length})`],
          ], this._filterStatus, (id) => { this._filterStatus = id; this._renderMain(); });
          filterNodes.push(seg.el);
        }
        if (this._bridges.length > 1) {
          const bOpts = [['all', 'All bridges'], ...this._bridges.map((b) => [b.bridge_id, b.area || b.name])];
          const bSeg = createSegmented('Filter by bridge', bOpts, this._filterBridge, (id) => { this._filterBridge = id; this._renderMain(); });
          filterNodes.push(bSeg.el);
        }
      }
      this._remotesFilterHost.replaceChildren(...filterNodes);
    }

    const visible = this._remotes.filter((r) => {
      if (this._filterStatus === 'deployed' && r.deployed === false) return false;
      if (this._filterStatus === 'drafts' && r.deployed !== false) return false;
      if (this._filterBridge !== 'all' && r.bridge_id !== this._filterBridge) return false;
      return true;
    });

    if (this._remotes.length === 0 && !this._loading) {
      this._galleryEl = null;
      this._cardPool.clear();
      const starter = h('div', { class: 'ir-starter' },
        h('div', { class: 'ir-starter-hero' },
          h('div', {},
            h('div', { class: 'ir-starter-title', text: 'Create your first virtual remote' }),
            h('p', {
              class: 'ir-starter-body',
              text: 'Import ready-made IR codes from your local library or teach buttons live from your physical remote, then deploy a clean handset card right here.',
            }),
          ),
          h('div', { class: 'ir-starter-actions' },
            h('button', {
              class: 'ui-btn ui-btn-primary',
              type: 'button',
              on: { click: () => this._openManual(null, 'library') },
            }, icon('mdi:database-search-outline'), libCount ? `Browse ${fmtCount(libCount)} IR remotes` : 'Browse IR library'),
            h('button', { class: 'ui-btn', type: 'button', on: { click: () => this._openWizard() } }, icon('mdi:magic-staff'), 'Start guided wizard'),
          ),
        ),
        h('div', { class: 'ir-starter-alt' },
          h('button', { class: 'ir-starter-tile', type: 'button', on: { click: () => this._openManual() } },
            h('span', { class: 'ir-starter-tile-ic' }, icon('mdi:tune-vertical')),
            h('span', {},
              h('div', { class: 'ir-starter-tile-t', text: 'Manual remote builder' }),
              h('div', { class: 'ir-starter-tile-s', text: 'Pick any device type, import a custom photo, customize buttons, or paste IR codes.' }),
            ),
          ),
          h('button', { class: 'ir-starter-tile', type: 'button', on: { click: () => this._openLibrarySettings() } },
            h('span', { class: 'ir-starter-tile-ic' }, icon('mdi:database-cog-outline')),
            h('span', {},
              h('div', { class: 'ir-starter-tile-t', text: 'IR code library & uploads' }),
              h('div', { class: 'ir-starter-tile-s', text: libCount ? `${fmtCount(libCount)} remotes cached locally. Check for updates or upload custom .ir files.` : 'Install Flipper-IRDB + SmartIR locally or upload custom .ir files.' }),
            ),
          ),
        ),
      );
      this._remotesBody.replaceChildren(starter);
    } else if (visible.length === 0) {
      this._galleryEl = null;
      this._remotesBody.replaceChildren(h('p', { class: 'ui-empty', text: 'No remotes match this filter.' }));
    } else {
      // Reuse existing <ir-remote-card> instances in place so pressing a button
      // NEVER destroys the gallery or resets mobile scroll position!
      const gallery = (this._galleryEl && this._galleryEl.parentNode === this._remotesBody)
        ? this._galleryEl
        : h('div', { class: 'ir-gallery' });

      const visibleIds = new Set(visible.map((r) => r.id));
      for (const [id, el] of this._cardPool.entries()) {
        if (!visibleIds.has(id)) {
          el.remove();
          this._cardPool.delete(id);
        }
      }

      const orderedCards = [];
      for (const remote of visible) {
        let card = this._cardPool.get(remote.id);
        if (!card) {
          card = document.createElement('ir-remote-card');
          this._cardPool.set(remote.id, card);
        }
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
        orderedCards.push(card);
      }

      const sameOrder = gallery.children.length === orderedCards.length
        && orderedCards.every((el, i) => gallery.children[i] === el);
      if (!sameOrder) {
        gallery.replaceChildren(...orderedCards);
      }
      if (gallery.parentNode !== this._remotesBody) {
        this._remotesBody.replaceChildren(gallery);
      }
      this._galleryEl = gallery;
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
  // Draft Constructors
  // -------------------------------------------------------------------------

  _buildBlankDraft(deviceTypeId = 'custom', bridgeId = null) {
    const dt = this._deviceTypeById(deviceTypeId);
    const bridge = this._bridgeById(bridgeId || this._defaultBridgeId());
    return {
      name: '',
      area: bridge?.area || '',
      category: dt.id,
      device_type: dt.id,
      visual_mode: 'svg',
      custom_image: '',
      image_fit: 'contain',
      icon: dt.icon,
      accent: dt.accent,
      chassis: dt.default_chassis || 'handset',
      columns: dt.default_columns || 2,
      bridge_id: bridge?.bridge_id || '',
      deployed: true,
      expose_entities: false,
      show_bridge_sensors: true,
      buttons: this._suggestedButtonsFor(dt.id),
    };
  }

  _buildDraftFromPreset(presetId, bridgeId) {
    const preset = this._presets.find((p) => p.id === presetId);
    if (!preset) return this._buildBlankDraft('custom', bridgeId);
    const bridge = this._bridgeById(bridgeId || this._defaultBridgeId());
    return {
      name: preset.id === 'blank' ? '' : preset.name,
      area: bridge?.area || '',
      category: preset.category || 'custom',
      device_type: preset.device_type || 'custom',
      visual_mode: 'svg',
      custom_image: '',
      image_fit: 'contain',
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

  // -------------------------------------------------------------------------
  // 3-Step Guided Wizard
  // -------------------------------------------------------------------------

  _openWizard({ presetId = null, bridgeId = null, existing = null, startStep = 1 } = {}) {
    const draft = existing
      ? deepClone(existing)
      : (presetId ? this._buildDraftFromPreset(presetId, bridgeId) : this._buildBlankDraft('custom', bridgeId));
    const firstBtn = (draft.buttons || []).find((b) => b.kind !== 'divider');
    this._wizard = {
      step: startStep,
      draft,
      buttonsTouched: Boolean(existing || presetId),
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
    const { h, icon, toast } = this._ui;
    const dlg = this._wizardDlg;
    const sameStep = wiz._lastRenderedStep === wiz.step;
    const prevScroll = sameStep ? (dlg.querySelector('.ir-dlg-body')?.scrollTop || 0) : 0;
    wiz._lastRenderedStep = wiz.step;
    this._closeDeviceTypePopover();

    const bridge = this._bridgeById(wiz.draft.bridge_id) || this._bridges[0] || null;
    const realButtons = (wiz.draft.buttons || []).filter((b) => b.kind !== 'divider');
    const learnedCount = realButtons.filter((b) => Boolean(b.signal)).length;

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
        }, icon('mdi:tune-vertical'), h('span', { class: 'ir-hide-xs', text: 'Manual' })),
        h('button', { class: 'ir-close-btn', type: 'button', attrs: { 'aria-label': 'Close' }, on: { click: () => dlg.close() } }, icon('mdi:close')),
      ),
    );

    const stepLabels = ['Device', 'Teach & test', 'Deploy'];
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
    if (wiz.error) body.append(h('div', { class: 'ir-error-banner', text: wiz.error }));

    if (wiz.step === 1) {
      const curType = this._deviceTypeById(wiz.draft.device_type);
      const previewCard = document.createElement('ir-remote-card');
      const refreshPreview = () => {
        previewCard.data = {
          hass: this._hass,
          remote: { ...wiz.draft, name: wiz.draft.name || curType.name },
          bridge,
          mode: 'preview',
        };
      };
      refreshPreview();

      const dtPicker = this._createDeviceTypePicker(dlg, wiz.draft.device_type, (dt) => {
        wiz.draft.device_type = dt.id;
        wiz.draft.category = dt.id;
        wiz.draft.icon = dt.icon;
        wiz.draft.accent = dt.accent;
        wiz.draft.columns = dt.default_columns || 2;
        wiz.draft.chassis = dt.default_chassis || 'handset';
        const anyLearned = (wiz.draft.buttons || []).some((b) => Boolean(b.signal));
        if (!anyLearned && !wiz.buttonsTouched) {
          wiz.draft.buttons = this._suggestedButtonsFor(dt.id);
          wiz.selectedButtonId = wiz.draft.buttons[0]?.id || null;
        }
        this._renderWizard();
      });

      const bridgeSel = h('select', {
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
      if (!this._bridges.length) {
        bridgeSel.append(h('option', { value: '', text: 'No IR bridge available yet' }));
      } else {
        for (const b of this._bridges) {
          const opt = h('option', { value: b.bridge_id, text: `${b.name}${b.model ? ` (${b.model})` : ''}${b.online ? '' : ' — Offline'}` });
          if (b.bridge_id === wiz.draft.bridge_id) opt.selected = true;
          bridgeSel.append(opt);
        }
      }

      const nameInput = h('input', {
        class: 'ir-input',
        type: 'text',
        value: wiz.draft.name || '',
        placeholder: `e.g. ${wiz.draft.area ? `${wiz.draft.area} ` : ''}${curType.name.split('/')[0].trim()}`,
        on: { input: (ev) => { wiz.draft.name = ev.target.value; wiz.error = ''; refreshPreview(); } },
      });

      const areaInput = this._createRoomInput(dlg, wiz.draft.area || '', (val) => {
        wiz.draft.area = val;
        refreshPreview();
      });

      const swatches = h('div', { class: 'ir-swatches' });
      for (const sw of this._accents) {
        swatches.append(h('button', {
          type: 'button',
          class: 'ir-swatch',
          title: sw.label,
          style: { background: sw.color },
          dataset: { selected: String(wiz.draft.accent === sw.color) },
          on: { click: () => { wiz.draft.accent = sw.color; this._renderWizard(); } },
        }));
      }

      const appearance = this._buildAppearanceControl(
        wiz.draft,
        () => this._renderWizard(),
        (msg) => { wiz.error = msg; this._renderWizard(); },
      );

      const formCol = h('div', { style: { display: 'flex', 'flex-direction': 'column', gap: '14px', 'min-width': '0' } },
        h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Device type' }), dtPicker),
        h('div', { class: 'ir-field-grid' },
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Remote name' }), nameInput),
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Room' }), areaInput),
        ),
        h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'IR bridge' }), bridgeSel),
        appearance,
        h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Accent color' }), swatches),
      );

      body.append(h('div', { class: 'ir-step1-layout' }, formCol, previewCard));
    }

    if (wiz.step === 2) {
      let activeIdx = realButtons.findIndex((b) => b.id === wiz.selectedButtonId);
      if (activeIdx < 0 && realButtons.length > 0) {
        activeIdx = 0;
        wiz.selectedButtonId = realButtons[0].id;
      }
      const activeBtn = realButtons[activeIdx] || null;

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

      const leftCol = h('div', { style: { display: 'flex', 'flex-direction': 'column', gap: '10px', 'min-width': '0' } },
        previewCard,
        h('div', { class: 'ui-meta', style: { 'text-align': 'center' }, text: `${learnedCount} of ${realButtons.length} buttons learned — tap any key to select it` }),
      );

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
                disabled: activeIdx <= 0 || wiz.listening,
                on: { click: () => { wiz.selectedButtonId = realButtons[activeIdx - 1].id; wiz.testStatus = ''; wiz.error = ''; this._renderWizard(); } },
              }, icon('mdi:chevron-left')),
              h('button', {
                class: 'ir-mini-btn icon-only',
                type: 'button',
                disabled: activeIdx >= realButtons.length - 1 || wiz.listening,
                on: { click: () => { wiz.selectedButtonId = realButtons[activeIdx + 1].id; wiz.testStatus = ''; wiz.error = ''; this._renderWizard(); } },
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
            if (err?.code !== 'cancelled') wiz.error = err?.message || 'Did not receive an IR signal. Try aiming closer to the bridge.';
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
            await this._hass.callWS({ type: 'rf_dashboard/ir/send', bridge_id: bridge.bridge_id, signal: activeBtn.signal, repeats: activeBtn.repeats || 1 });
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
              h('button', { class: 'ui-btn', type: 'button', on: { click: () => { this._cancelActiveLearn(bridge?.bridge_id); wiz.listening = false; this._renderWizard(); } } }, 'Cancel'),
            ),
          );
        } else if (activeBtn.signal) {
          station.append(
            h('div', { class: 'ir-captured-box' },
              h('div', { class: 'ir-captured-row' },
                h('strong', { style: { display: 'inline-flex', 'align-items': 'center', gap: '6px', color: 'var(--c-ok)' } },
                  icon('mdi:check-circle'), `Learned (${signalSummary(activeBtn.signal)})`),
                h('button', { class: 'ir-mini-btn', type: 'button', on: { click: startLearnForActive } }, icon('mdi:refresh'), 'Re-learn'),
              ),
              wiz.testStatus
                ? h('div', { class: 'ui-sub', style: { color: 'var(--c-ink)' }, text: wiz.testStatus })
                : h('div', { class: 'ui-sub', text: 'Tap Test on device to make sure your appliance responds, then continue.' }),
              h('div', { class: 'ir-row-actions' },
                h('button', { class: 'ui-btn ui-btn-transmit', type: 'button', disabled: wiz.testing || !bridge?.online, on: { click: testActiveButton } }, icon('mdi:send'), wiz.testing ? 'Sending…' : 'Test on device'),
                activeIdx < realButtons.length - 1
                  ? h('button', { class: 'ui-btn ui-btn-primary', type: 'button', on: { click: () => { wiz.selectedButtonId = realButtons[activeIdx + 1].id; wiz.testStatus = ''; wiz.error = ''; this._renderWizard(); } } }, `Next: ${realButtons[activeIdx + 1].label}`, icon('mdi:arrow-right'))
                  : h('button', { class: 'ui-btn ui-btn-primary', type: 'button', on: { click: () => { wiz.step = 3; this._renderWizard(); } } }, 'Review & deploy', icon('mdi:arrow-right')),
              ),
            ),
          );
        } else {
          station.append(
            h('div', { class: 'ir-listen-box' },
              h('p', { class: 'ui-sub', text: `Press Listen, then aim your physical remote at ${bridge?.name || 'your IR bridge'} and tap ${activeBtn.label}.` }),
              h('div', { class: 'ir-row-actions', style: { 'justify-content': 'center' } },
                h('button', { class: 'ui-btn ui-btn-primary', type: 'button', disabled: !bridge?.online, on: { click: startLearnForActive } }, icon('mdi:access-point-network'), 'Listen for IR signal'),
                activeIdx < realButtons.length - 1
                  ? h('button', { class: 'ui-btn', type: 'button', on: { click: () => { wiz.selectedButtonId = realButtons[activeIdx + 1].id; this._renderWizard(); } } }, 'Skip')
                  : null,
              ),
            ),
          );
        }

        if (wiz.showPaste) {
          const ta = h('textarea', { class: 'ir-textarea', rows: 2, placeholder: 'Paste Tuya/SmartIR base64, Pronto hex (0000 ...), or raw timings [9000, -4500, ...]', value: serializeSignalForInput(activeBtn.signal) });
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
                      if (!sig) wiz.error = 'Paste a valid IR code, Pronto hex, or JSON timings array.';
                      else { activeBtn.signal = sig; wiz.showPaste = false; wiz.error = ''; }
                      this._renderWizard();
                    },
                  },
                }, 'Apply code'),
                h('button', { class: 'ir-mini-btn', type: 'button', on: { click: () => { wiz.showPaste = false; this._renderWizard(); } } }, 'Cancel'),
              ),
            ),
          );
        }

        station.append(
          h('div', { class: 'ir-toggle-row' },
            h('span', { class: 'ui-sub', text: 'Auto-advance after capture' }),
            h('input', { type: 'checkbox', class: 'ui-switch', checked: wiz.autoAdvance, attrs: { role: 'switch' }, on: { change: (ev) => { wiz.autoAdvance = ev.target.checked; } } }),
          ),
          h('div', { class: 'ir-row-actions', style: { 'justify-content': 'space-between' } },
            h('div', { class: 'ir-row-actions' },
              h('button', {
                class: 'ir-mini-btn',
                type: 'button',
                on: {
                  click: () => {
                    const nb = { id: newBtnId(), kind: 'button', label: `Button ${realButtons.length + 1}`, sublabel: '', icon: 'mdi:gesture-tap-button', span: 1, tone: 'default', repeats: 1, signal: null };
                    wiz.draft.buttons.push(nb);
                    wiz.buttonsTouched = true;
                    wiz.selectedButtonId = nb.id;
                    this._renderWizard();
                  },
                },
              }, icon('mdi:plus'), 'Add button'),
              h('button', { class: 'ir-mini-btn', type: 'button', on: { click: () => { wiz.showPaste = !wiz.showPaste; this._renderWizard(); } } }, icon('mdi:code-tags'), 'Paste code'),
            ),
            realButtons.length > 1
              ? h('button', {
                  class: 'ir-mini-btn danger',
                  type: 'button',
                  on: {
                    click: () => {
                      wiz.draft.buttons = wiz.draft.buttons.filter((b) => b.id !== activeBtn.id);
                      wiz.buttonsTouched = true;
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

    if (wiz.step === 3) {
      const livePreview = document.createElement('ir-remote-card');
      livePreview.data = { hass: this._hass, remote: wiz.draft, bridge, mode: 'preview' };

      const summary = h('div', { class: 'ir-review-card' },
        h('div', { style: { 'font-size': '16px', 'font-weight': '600' }, text: 'Ready to deploy' }),
        h('p', { class: 'ui-sub', text: 'Tap any learned button on the live preview to confirm your device responds before deploying to the IR tab.' }),
        h('div', { class: 'ir-pills' },
          h('span', { class: 'ir-pill' }, icon('mdi:access-point'), bridge?.name || 'No bridge'),
          h('span', { class: 'ir-pill' }, icon('mdi:check-circle-outline'), `${learnedCount} of ${realButtons.length} buttons learned`),
          wiz.draft.area ? h('span', { class: 'ir-pill' }, icon('mdi:home-outline'), wiz.draft.area) : null,
        ),
        h('div', { class: 'ir-toggle-row' },
          h('div', {}, h('div', { style: { 'font-weight': '500' }, text: 'Show room temperature & humidity' }), h('div', { class: 'ui-meta', text: 'Uses the room’s temperature & humidity sensors from Home Assistant.' })),
          h('input', { type: 'checkbox', class: 'ui-switch', checked: wiz.draft.show_bridge_sensors !== false, attrs: { role: 'switch' }, on: { change: (ev) => { wiz.draft.show_bridge_sensors = ev.target.checked; this._renderWizard(); } } }),
        ),
        h('div', { class: 'ir-toggle-row' },
          h('div', {}, h('div', { style: { 'font-weight': '500' }, text: 'Also create per-button entities' }), h('div', { class: 'ui-meta', text: 'Optional. A native Home Assistant remote entity and device are created automatically.' })),
          h('input', { type: 'checkbox', class: 'ui-switch', checked: Boolean(wiz.draft.expose_entities), attrs: { role: 'switch' }, on: { change: (ev) => { wiz.draft.expose_entities = ev.target.checked; } } }),
        ),
      );
      body.append(h('div', { class: 'ir-review-layout' }, livePreview, summary));
    }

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
        const cleanDraft = { ...wiz.draft, deployed: deploy };
        delete cleanDraft._imgMeta;
        await this._hass.callWS({ type: 'rf_dashboard/ir/remote/save', remote: cleanDraft });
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
        ? h('button', { class: 'ui-btn', type: 'button', disabled: wiz.listening || wiz.saving, on: { click: () => { wiz.step -= 1; wiz.error = ''; this._renderWizard(); } } }, icon('mdi:arrow-left'), 'Back')
        : h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Cancel'),
      h('div', { class: 'ir-dlg-foot-r' },
        wiz.step === 1
          ? h('button', {
              class: 'ui-btn ui-btn-primary',
              type: 'button',
              on: {
                click: () => {
                  if (!wiz.draft.name?.trim()) { wiz.error = 'Enter a name for this remote.'; this._renderWizard(); return; }
                  wiz.step = 2;
                  wiz.error = '';
                  this._renderWizard();
                },
              },
            }, 'Next: Teach', icon('mdi:arrow-right'))
          : wiz.step === 2
            ? [
                h('button', { class: 'ui-btn', type: 'button', disabled: wiz.listening || wiz.saving, on: { click: () => saveWizard(false) } }, 'Draft'),
                h('button', { class: 'ui-btn ui-btn-primary', type: 'button', disabled: wiz.listening, on: { click: () => { wiz.step = 3; wiz.error = ''; this._renderWizard(); } } }, 'Review', icon('mdi:arrow-right')),
              ]
            : [
                h('button', { class: 'ui-btn', type: 'button', disabled: wiz.saving, on: { click: () => saveWizard(false) } }, 'Draft'),
                h('button', { class: 'ui-btn ui-btn-primary', type: 'button', disabled: wiz.saving, on: { click: () => saveWizard(true) } }, icon('mdi:rocket-launch-outline'), wiz.saving ? 'Deploying…' : 'Deploy'),
              ],
      ),
    );

    dlg.replaceChildren(head, stepsBar, body, foot);
    if (prevScroll > 0) body.scrollTop = prevScroll;
  }

  // -------------------------------------------------------------------------
  // Mobile-First Manual Remote Builder + Integrated Faceted IR Library Browser
  // -------------------------------------------------------------------------

  _openManual(existing = null, initialTab = 'build') {
    const draft = existing
      ? deepClone(existing)
      : this._buildBlankDraft('custom', this._defaultBridgeId());
    this._manual = {
      draft,
      isEdit: Boolean(existing?.id),
      activeTab: initialTab, // 'build' | 'library' | 'preview'
      buttonsTouched: Boolean(existing),
      offerSuggestedFor: null,
      learningBtnId: null,
      expandedCodeBtnId: null,
      iconPickerBtnId: null,
      showJson: false,
      error: '',
      saving: false,
      lib: {
        deviceType: draft.device_type && draft.device_type !== 'custom' ? draft.device_type : 'all',
        brand: 'all',
        query: '',
        source: 'all',
        loading: false,
        detailLoading: false,
        syncing: false,
        result: null,
        selectedDevice: null,
        checkedIds: new Set(),
        error: '',
      },
    };
    this._renderManual();
    if (!this._manualDlg.open) this._manualDlg.showModal();
  }

  _renderManual() {
    const man = this._manual;
    if (!man || !this._ui) return;
    const { h, icon, createSegmented, toast } = this._ui;
    const dlg = this._manualDlg;
    const sameTab = man._lastRenderedTab === man.activeTab;
    const prevScroll = sameTab ? (dlg.querySelector('.ir-dlg-body')?.scrollTop || 0) : 0;
    man._lastRenderedTab = man.activeTab;
    this._closeDeviceTypePopover();

    const bridge = this._bridgeById(man.draft.bridge_id) || this._bridges[0] || null;
    const curType = this._deviceTypeById(man.draft.device_type);
    const cols = man.draft.columns >= 3 ? 3 : 2;
    const compact = this._isCompactViewport();

    const head = h('div', { class: 'ir-dlg-head' },
      h('div', { class: 'ir-dlg-head-l' },
        icon('mdi:tune-vertical'),
        h('h2', { class: 'ir-dlg-title', text: man.isEdit ? `Edit ${man.draft.name}` : 'Create custom remote' }),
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
        }, icon('mdi:magic-staff'), h('span', { class: 'ir-hide-xs', text: 'Wizard' })),
        h('button', { class: 'ir-close-btn', type: 'button', attrs: { 'aria-label': 'Close' }, on: { click: () => dlg.close() } }, icon('mdi:close')),
      ),
    );

    const tabOpts = compact
      ? [['build', 'Build'], ['library', 'IR library'], ['preview', 'Preview']]
      : [['build', 'Design & buttons'], ['library', 'Import from IR library']];
    const activeTab = (!compact && man.activeTab === 'preview') ? 'build' : man.activeTab;

    const tabSeg = createSegmented('Builder views', tabOpts, activeTab, (next) => {
      man.activeTab = next;
      this._renderManual();
    });

    const subbar = h('div', { class: 'ir-dlg-subbar' },
      tabSeg.el,
      !compact && this._libStatus?.total_devices
        ? h('span', { class: 'ui-meta', text: `${fmtCount(this._libStatus.total_devices)} remotes in local library` })
        : null,
    );

    const body = h('div', { class: 'ir-dlg-body' });
    if (man.error) body.append(h('div', { class: 'ir-error-banner', text: man.error }));

    const preview = document.createElement('ir-remote-card');
    const syncPreview = () => {
      preview.data = {
        hass: this._hass,
        remote: { ...man.draft, name: man.draft.name || curType.name },
        bridge,
        mode: 'preview',
      };
    };
    syncPreview();

    const buildButtonsWorkbench = () => {
      const rightCol = h('div', { class: 'ir-manual-right' });
      const btnCount = (man.draft.buttons || []).filter((b) => b.kind !== 'divider').length;
      rightCol.append(
        h('div', { class: 'ir-row-actions', style: { 'justify-content': 'space-between' } },
          h('strong', { style: { 'font-size': '14.5px' }, text: `Buttons (${btnCount})` }),
          h('div', { class: 'ir-row-actions' },
            h('button', {
              class: 'ir-mini-btn active',
              type: 'button',
              on: {
                click: () => {
                  man.buttonsTouched = true;
                  man.draft.buttons.push({ id: newBtnId(), kind: 'button', label: 'New button', sublabel: '', icon: 'mdi:gesture-tap-button', span: 1, tone: 'default', repeats: 1, signal: null });
                  this._renderManual();
                },
              },
            }, icon('mdi:plus'), 'Add'),
            h('button', {
              class: 'ir-mini-btn',
              type: 'button',
              on: { click: () => { man.buttonsTouched = true; man.draft.buttons.push({ id: newBtnId(), kind: 'divider', label: 'Section', span: 3 }); this._renderManual(); } },
            }, icon('mdi:minus'), 'Divider'),
            h('button', {
              class: `ir-mini-btn${man.showJson ? ' active' : ''}`,
              type: 'button',
              on: { click: () => { man.showJson = !man.showJson; this._renderManual(); } },
            }, icon('mdi:code-json'), 'JSON'),
          ),
        ),
      );

      if (man.showJson) {
        const cleanForExport = deepClone(man.draft);
        delete cleanForExport._imgMeta;
        const jsonTa = h('textarea', { class: 'ir-textarea', rows: 6, value: JSON.stringify(cleanForExport, null, 2) });
        rightCol.append(
          h('div', { class: 'ir-code-drawer' },
            h('div', { class: 'ui-meta', text: 'Export or paste a complete remote JSON definition.' }),
            jsonTa,
            h('div', { class: 'ir-row-actions' },
              h('button', {
                class: 'ir-mini-btn active',
                type: 'button',
                on: {
                  click: () => {
                    try {
                      const parsed = JSON.parse(jsonTa.value);
                      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.buttons)) throw new Error('JSON must include a buttons array.');
                      man.draft = { ...man.draft, ...parsed, id: man.draft.id || parsed.id };
                      man.buttonsTouched = true;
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
                on: { click: async () => { const ok = await copyTextSafe(jsonTa.value); toast(this, ok ? 'Copied remote JSON' : 'Select and copy above'); } },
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
          man.buttonsTouched = true;
          this._renderManual();
        };

        if (btn.kind === 'divider') {
          list.append(
            h('div', { class: 'ir-btn-row' },
              h('div', { class: 'ir-btn-row-head' },
                h('span', { class: 'ui-meta', text: 'Divider' }),
                h('input', { class: 'ir-inline-input', type: 'text', value: btn.label || '', on: { input: (ev) => { btn.label = ev.target.value; man.buttonsTouched = true; syncPreview(); } } }),
                h('button', { class: 'ir-mini-btn icon-only', type: 'button', disabled: idx === 0, on: { click: () => moveRow(-1) } }, icon('mdi:chevron-up')),
                h('button', { class: 'ir-mini-btn icon-only', type: 'button', disabled: idx === man.draft.buttons.length - 1, on: { click: () => moveRow(1) } }, icon('mdi:chevron-down')),
                h('button', { class: 'ir-mini-btn icon-only danger', type: 'button', on: { click: () => { man.draft.buttons.splice(idx, 1); man.buttonsTouched = true; this._renderManual(); } } }, icon('mdi:delete-outline')),
              ),
            ),
          );
          return;
        }

        const row = h('div', { class: 'ir-btn-row', dataset: { learning: String(isLearning) } });
        const learned = Boolean(btn.signal);
        const isFull = (btn.span || 1) >= cols;

        // Clean 2-row card layout that never overflows on 375px iPhone screens!
        row.append(
          h('div', { class: 'ir-btn-row-head' },
            h('button', {
              class: `ir-mini-btn icon-only${man.iconPickerBtnId === btn.id ? ' active' : ''}`,
              type: 'button',
              title: 'Choose icon',
              on: { click: () => { man.iconPickerBtnId = man.iconPickerBtnId === btn.id ? null : btn.id; this._renderManual(); } },
            }, icon(btn.icon || 'mdi:gesture-tap-button')),
            h('input', {
              class: 'ir-inline-input',
              type: 'text',
              value: btn.label || '',
              placeholder: 'Button label',
              on: { input: (ev) => { btn.label = ev.target.value; man.buttonsTouched = true; syncPreview(); } },
            }),
            h('button', {
              class: 'ir-mini-btn icon-only danger',
              type: 'button',
              title: 'Delete button',
              on: { click: () => { man.draft.buttons.splice(idx, 1); man.buttonsTouched = true; this._renderManual(); } },
            }, icon('mdi:delete-outline')),
          ),
          h('div', { class: 'ir-btn-row-tools' },
            isLearning
              ? h('button', {
                  class: 'ir-mini-btn active',
                  type: 'button',
                  on: { click: () => { this._cancelActiveLearn(bridge?.bridge_id); man.learningBtnId = null; this._renderManual(); } },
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
                        const sig = await this._runLearn(bridge.bridge_id, { remoteDevice: man.draft.name || 'ir_remote', remoteCommand: btn.id });
                        if (sig) { btn.signal = sig; man.buttonsTouched = true; toast(this, `Learned ${btn.label}`); }
                      } catch (err) {
                        if (err?.code !== 'cancelled') man.error = err?.message || `Failed to learn ${btn.label}.`;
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
              on: {
                click: async () => {
                  try {
                    await this._hass.callWS({ type: 'rf_dashboard/ir/send', bridge_id: bridge.bridge_id, signal: btn.signal, repeats: btn.repeats || 1 });
                    toast(this, `Sent ${btn.label}`);
                  } catch (err) {
                    man.error = err?.message || `Failed to test ${btn.label}.`;
                    this._renderManual();
                  }
                },
              },
            }, icon('mdi:send'), 'Test'),
            h('button', {
              class: `ir-mini-btn${isFull ? ' active' : ''}`,
              type: 'button',
              title: 'Toggle full-width key',
              text: isFull ? 'Full' : '1×',
              on: { click: () => { btn.span = isFull ? 1 : cols; man.buttonsTouched = true; this._renderManual(); } },
            }),
            h('button', {
              class: `ir-mini-btn icon-only${btn.tone === 'accent' ? ' active' : ''}`,
              type: 'button',
              title: 'Accent highlight',
              on: { click: () => { btn.tone = btn.tone === 'accent' ? 'default' : 'accent'; man.buttonsTouched = true; this._renderManual(); } },
            }, icon('mdi:palette-outline')),
            h('button', {
              class: `ir-mini-btn icon-only${man.expandedCodeBtnId === btn.id ? ' active' : ''}`,
              type: 'button',
              title: 'Edit raw IR code & options',
              on: { click: () => { man.expandedCodeBtnId = man.expandedCodeBtnId === btn.id ? null : btn.id; this._renderManual(); } },
            }, icon('mdi:code-tags')),
            h('button', { class: 'ir-mini-btn icon-only', type: 'button', disabled: idx === 0, title: 'Move up', on: { click: () => moveRow(-1) } }, icon('mdi:chevron-up')),
            h('button', { class: 'ir-mini-btn icon-only', type: 'button', disabled: idx === man.draft.buttons.length - 1, title: 'Move down', on: { click: () => moveRow(1) } }, icon('mdi:chevron-down')),
          ),
        );

        if (isLearning) {
          row.append(h('div', { class: 'ui-meta', style: { color: 'var(--c-accent)' }, text: `Listening on ${bridge?.name || 'IR bridge'}… aim your remote and press ${btn.label}.` }));
        }

        if (man.iconPickerBtnId === btn.id) {
          const icGrid = h('div', { class: 'ir-icon-grid' });
          for (const icName of QUICK_ICONS) {
            icGrid.append(h('button', {
              type: 'button',
              class: 'ir-icon-pick',
              title: icName,
              dataset: { selected: String(btn.icon === icName) },
              on: { click: () => { btn.icon = icName; man.buttonsTouched = true; man.iconPickerBtnId = null; this._renderManual(); } },
            }, icon(icName)));
          }
          const customIc = h('input', {
            class: 'ir-inline-input',
            type: 'text',
            value: btn.icon || '',
            placeholder: 'mdi:custom-icon',
            on: { change: (ev) => { const v = ev.target.value.trim(); if (v.startsWith('mdi:')) { btn.icon = v; man.buttonsTouched = true; this._renderManual(); } } },
          });
          row.append(h('div', { class: 'ir-code-drawer' }, icGrid, customIc));
        }

        if (man.expandedCodeBtnId === btn.id) {
          const codeTa = h('textarea', {
            class: 'ir-textarea',
            rows: 2,
            placeholder: 'Tuya/SmartIR base64, Pronto hex (0000 ...), or raw timings [9000, -4500, ...]',
            value: serializeSignalForInput(btn.signal),
          });
          const repInput = h('input', { class: 'ir-input', type: 'number', min: 1, max: 10, value: String(btn.repeats || 1), on: { change: (ev) => { btn.repeats = Math.max(1, Math.min(10, Number(ev.target.value) || 1)); } } });
          const subInput = h('input', { class: 'ir-input', type: 'text', value: btn.sublabel || '', placeholder: 'Optional hint (e.g. Heat / ECO)', on: { input: (ev) => { btn.sublabel = ev.target.value; } } });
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
                  on: { click: () => { btn.signal = parseManualCodeInput(codeTa.value, btn.signal); man.buttonsTouched = true; man.expandedCodeBtnId = null; this._renderManual(); } },
                }, 'Save code'),
                btn.signal ? h('button', { class: 'ir-mini-btn danger', type: 'button', on: { click: () => { btn.signal = null; man.expandedCodeBtnId = null; this._renderManual(); } } }, 'Clear code') : null,
              ),
            ),
          );
        }

        list.append(row);
      });
      rightCol.append(list);
      return rightCol;
    };

    const buildSettingsColumn = (includePreview) => {
      const appearance = this._buildAppearanceControl(
        man.draft,
        () => this._renderManual(),
        (msg) => { man.error = msg; this._renderManual(); },
      );

      const bridgeSel = h('select', { class: 'ir-select', on: { change: (ev) => { man.draft.bridge_id = ev.target.value; this._renderManual(); } } });
      if (!this._bridges.length) {
        bridgeSel.append(h('option', { value: '', text: 'No IR bridge available' }));
      } else {
        for (const b of this._bridges) {
          const o = h('option', { value: b.bridge_id, text: `${b.name}${b.online ? '' : ' (Offline)'}` });
          if (b.bridge_id === man.draft.bridge_id) o.selected = true;
          bridgeSel.append(o);
        }
      }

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
        h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'IR bridge' }), bridgeSel),
        h('div', { class: 'ir-field-grid' },
          h('div', { class: 'ir-field' },
            h('label', { class: 'ir-label', text: 'Keypad columns' }),
            h('select', { class: 'ir-select', on: { change: (ev) => { man.draft.columns = Number(ev.target.value); this._renderManual(); } } },
              ...[2, 3].map((c) => { const o = h('option', { value: String(c), text: `${c} columns` }); if (cols === c) o.selected = true; return o; }),
            ),
          ),
          h('div', { class: 'ir-field' },
            h('label', { class: 'ir-label', text: 'Keypad frame' }),
            h('select', { class: 'ir-select', on: { change: (ev) => { man.draft.chassis = ev.target.value; this._renderManual(); } } },
              ...[['handset', 'Handset'], ['curved', 'Curved wand'], ['compact', 'Compact pad'], ['grid', 'Minimal grid']].map(([v, l]) => { const o = h('option', { value: v, text: l }); if ((man.draft.chassis || 'handset') === v) o.selected = true; return o; }),
            ),
          ),
        ),
        h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Accent color' }), swatches),
        this._buildPlugField(man.draft, () => this._renderManual()),
        h('div', { class: 'ir-toggle-row' },
          h('span', { class: 'ui-meta', text: 'Show room temp & humidity' }),
          h('input', { type: 'checkbox', class: 'ui-switch', checked: man.draft.show_bridge_sensors !== false, attrs: { role: 'switch' }, on: { change: (ev) => { man.draft.show_bridge_sensors = ev.target.checked; this._renderManual(); } } }),
        ),
        h('div', { class: 'ir-toggle-row' },
          h('span', { class: 'ui-meta', text: 'Also create per-button entities' }),
          h('input', { type: 'checkbox', class: 'ui-switch', checked: Boolean(man.draft.expose_entities), attrs: { role: 'switch' }, on: { change: (ev) => { man.draft.expose_entities = ev.target.checked; } } }),
        ),
      );

      return h('div', { class: 'ir-manual-left' }, includePreview ? preview : null, appearance, settingsBox);
    };

    const handleLibraryImport = (libDev, chosenButtons, mode) => {
      const dt = this._deviceTypeById(libDev.device_type);
      const imported = chosenButtons.map((b, idx) => ({
        id: b.id || newBtnId(),
        kind: 'button',
        label: b.label,
        sublabel: '',
        icon: b.icon || 'mdi:gesture-tap-button',
        span: idx === 0 && /power/i.test(b.label) ? (man.draft.columns || dt.default_columns || 2) : 1,
        tone: /power/i.test(b.label) ? 'accent' : 'default',
        repeats: 1,
        signal: deepClone(b.signal),
      }));

      if (mode === 'replace') {
        man.draft.buttons = imported;
        if (man.draft.device_type === 'custom' && libDev.device_type !== 'custom') {
          man.draft.device_type = dt.id;
          man.draft.category = dt.id;
          man.draft.icon = dt.icon;
          man.draft.accent = dt.accent;
          man.draft.columns = dt.default_columns || 2;
        }
      } else {
        man.draft.buttons = [...(man.draft.buttons || []), ...imported];
      }

      if (!man.draft.name?.trim()) {
        man.draft.name = `${libDev.brand} ${libDev.model}`.trim();
      }
      man.buttonsTouched = true;
      man.lib.selectedDevice = null;
      man.activeTab = 'build';
      toast(this, `Imported ${imported.length} button${imported.length === 1 ? '' : 's'} from ${libDev.brand} ${libDev.model}`);
      this._renderManual();
    };

    // Mobile "Preview" tab
    if (compact && activeTab === 'preview') {
      body.append(
        h('p', { class: 'ui-meta', text: 'Tap any learned button below to test your virtual remote live.' }),
        preview,
      );
    } else if (compact && activeTab === 'library') {
      body.append(this._renderLibraryBrowser(man.lib, bridge, {
        onImport: handleLibraryImport,
        onInstalled: () => { this._renderMain(); this._renderManual(); },
      }));
    } else {
      // Top Identity Bar: Device Type (first, with icons!) | Remote Name | Room
      const dtPicker = this._createDeviceTypePicker(dlg, man.draft.device_type, (dt) => {
        man.draft.device_type = dt.id;
        man.draft.category = dt.id;
        man.draft.icon = dt.icon;
        man.draft.accent = dt.accent;
        man.draft.columns = dt.default_columns || 2;
        man.draft.chassis = dt.default_chassis || 'handset';
        man.lib.deviceType = dt.id === 'custom' ? 'all' : dt.id;
        man.lib.result = null;
        const anyLearned = (man.draft.buttons || []).some((b) => Boolean(b.signal));
        if (!anyLearned && !man.buttonsTouched) {
          man.draft.buttons = this._suggestedButtonsFor(dt.id);
          man.offerSuggestedFor = null;
        } else if (dt.id !== 'custom') {
          man.offerSuggestedFor = dt;
        }
        this._renderManual();
      });

      const nameInput = h('input', {
        class: 'ir-input',
        type: 'text',
        value: man.draft.name || '',
        placeholder: `e.g. ${man.draft.area ? `${man.draft.area} ` : ''}${curType.name.split('/')[0].trim()}`,
        on: { input: (ev) => { man.draft.name = ev.target.value; man.error = ''; syncPreview(); } },
      });

      const areaInput = this._createRoomInput(dlg, man.draft.area || '', (val) => {
        man.draft.area = val;
        syncPreview();
      });

      body.append(
        h('div', { class: 'ir-manual-top' },
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Device type' }), dtPicker),
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Remote name' }), nameInput),
          h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Room' }), areaInput),
        ),
      );

      if (man.offerSuggestedFor) {
        const dt = man.offerSuggestedFor;
        body.append(
          h('div', { class: 'ir-suggest-banner' },
            h('span', { text: `Replace buttons with standard ${dt.name} keys?` }),
            h('div', { class: 'ir-row-actions' },
              h('button', { class: 'ir-mini-btn active', type: 'button', on: { click: () => { man.draft.buttons = this._suggestedButtonsFor(dt.id); man.offerSuggestedFor = null; this._renderManual(); } } }, 'Load suggested'),
              h('button', { class: 'ir-mini-btn', type: 'button', on: { click: () => { man.offerSuggestedFor = null; this._renderManual(); } } }, 'Keep mine'),
            ),
          ),
        );
      }

      if (compact) {
        // Mobile Build view: clean single-column vertical flow (zero horizontal scroll!)
        body.append(buildSettingsColumn(false), buildButtonsWorkbench());
      } else {
        // Desktop split pane: Left = sticky Preview + Settings, Right = Buttons OR IR Library
        const rightPane = activeTab === 'library'
          ? this._renderLibraryBrowser(man.lib, bridge, {
              onImport: handleLibraryImport,
              onInstalled: () => { this._renderMain(); this._renderManual(); },
            })
          : buildButtonsWorkbench();
        body.append(h('div', { class: 'ir-manual-layout' }, buildSettingsColumn(true), rightPane));
      }
    }

    const saveManual = async (deploy) => {
      if (!man.draft.name?.trim()) {
        man.activeTab = 'build';
        man.error = 'Give your remote a name before saving.';
        this._renderManual();
        return;
      }
      man.saving = true;
      man.error = '';
      this._renderManual();
      try {
        const cleanDraft = { ...man.draft, deployed: deploy };
        delete cleanDraft._imgMeta;
        await this._hass.callWS({ type: 'rf_dashboard/ir/remote/save', remote: cleanDraft });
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
        h('button', { class: 'ui-btn', type: 'button', disabled: man.saving || Boolean(man.learningBtnId), on: { click: () => saveManual(false) } }, 'Draft'),
        h('button', { class: 'ui-btn ui-btn-primary', type: 'button', disabled: man.saving || Boolean(man.learningBtnId), on: { click: () => saveManual(true) } }, icon('mdi:check'), man.isEdit ? 'Save' : 'Deploy'),
      ),
    );

    dlg.replaceChildren(head, subbar, body, foot);
    if (prevScroll > 0) body.scrollTop = prevScroll;
  }

  // -------------------------------------------------------------------------
  // Quick Single-Button Teach Dialog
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

    dlg.append(
      h('div', { class: 'ir-dlg-head' },
        h('div', { class: 'ir-dlg-head-l' }, icon(btn?.icon || 'mdi:remote'), h('h2', { class: 'ir-dlg-title', text: `Teach ${btn?.label || 'button'}` })),
        h('button', { class: 'ir-close-btn', type: 'button', on: { click: () => dlg.close() } }, icon('mdi:close')),
      ),
    );

    const body = h('div', { class: 'ir-dlg-body' });
    if (qt.error) body.append(h('div', { class: 'ir-error-banner', text: qt.error }));

    const start = async () => {
      if (!bridge?.online) { qt.error = 'Assigned IR bridge is offline.'; this._renderQuickTeach(); return; }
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
          h('button', { class: 'ui-btn', type: 'button', on: { click: () => { this._cancelActiveLearn(bridge?.bridge_id); qt.listening = false; this._renderQuickTeach(); } } }, 'Cancel'),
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
                  try { await this._hass.callWS({ type: 'rf_dashboard/ir/send', bridge_id: bridge.bridge_id, signal: qt.signal }); qt.status = `Sent test signal via ${bridge.name}`; }
                  catch (err) { qt.error = err?.message || 'Test failed.'; }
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
    dlg.append(body, foot);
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

    dlg.append(
      h('div', { class: 'ir-dlg-head' },
        h('div', { class: 'ir-dlg-head-l' }, icon('mdi:radar'), h('h2', { class: 'ir-dlg-title', text: `Test ${sn.bridge.name}` })),
        h('button', { class: 'ir-close-btn', type: 'button', on: { click: () => dlg.close() } }, icon('mdi:close')),
      ),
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
          h('button', { class: 'ui-btn', type: 'button', on: { click: () => { this._cancelActiveLearn(sn.bridge.bridge_id); sn.listening = false; this._renderSniffer(); } } }, 'Cancel'),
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
                    try { await this._hass.callWS({ type: 'rf_dashboard/ir/send', bridge_id: sn.bridge.bridge_id, signal: sn.signal }); sn.status = 'Replayed signal cleanly.'; }
                    catch (err) { sn.error = err?.message || 'Replay failed.'; }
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
              h('button', { class: 'ir-mini-btn', type: 'button', on: { click: async () => { const ok = await copyTextSafe(raw); toast(this, ok ? 'Copied IR code' : 'Select and copy above'); } } }, icon('mdi:content-copy'), 'Copy code'),
            ),
          ),
        );
      }
    }

    const foot = h('div', { class: 'ir-dlg-foot' },
      h('span', { class: 'ui-meta', text: ADAPTER_LABELS[sn.bridge.adapter] || sn.bridge.adapter }),
      h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Done'),
    );
    dlg.append(body, foot);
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

    const firstBtn = remote.buttons?.find((b) => b.kind !== 'divider');
    const yaml = `type: custom:ir-remote-card\nremote_id: ${remote.id}`;
    const svcYaml = remote.entity_id
      ? `action: remote.send_command\ntarget:\n  entity_id: ${remote.entity_id}\ndata:\n  command: ${firstBtn?.label || firstBtn?.id || 'Power'}`
      : `action: rf_dashboard.send_ir\ndata:\n  remote_id: ${remote.id}\n  button_id: ${firstBtn?.id || 'power'}`;

    dlg.append(
      h('div', { class: 'ir-dlg-head' },
        h('div', { class: 'ir-dlg-head-l' }, icon('mdi:code-tags'), h('h2', { class: 'ir-dlg-title', text: `Use ${remote.name} anywhere` })),
        h('button', { class: 'ir-close-btn', type: 'button', on: { click: () => dlg.close() } }, icon('mdi:close')),
      ),
      h('div', { class: 'ir-dlg-body' },
        remote.entity_id
          ? h('div', { class: 'ir-field' },
              h('label', { class: 'ir-label', text: 'Native Home Assistant remote entity' }),
              h('pre', { class: 'ir-code-pre', text: remote.entity_id }),
            )
          : null,
        h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Add this card to any Home Assistant dashboard' }), h('pre', { class: 'ir-code-pre', text: yaml })),
        h('div', { class: 'ir-field' }, h('label', { class: 'ir-label', text: 'Call from an automation or script' }), h('pre', { class: 'ir-code-pre', text: svcYaml })),
      ),
      h('div', { class: 'ir-dlg-foot' },
        h('button', { class: 'ui-btn', type: 'button', on: { click: () => dlg.close() } }, 'Close'),
        h('button', {
          class: 'ui-btn ui-btn-primary',
          type: 'button',
          on: { click: async () => { const ok = await copyTextSafe(yaml); toast(this, ok ? 'Copied card YAML' : 'Select and copy above'); } },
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
    description: 'Bridge-agnostic IR remote manager, guided learning wizard, manual builder, local IR code library, and virtual remotes.',
  });
}
