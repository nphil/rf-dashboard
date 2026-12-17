// Virtual IR Remote Card — standalone Lovelace card & embedded preview/controller.
// Zero-dependency ES module + Shadow DOM. Renders an OpenGarden/Kibble-inspired
// architectural device stage (bespoke SVG per device type or smartly-fitted custom
// photo) paired with a tactile infrared handset keypad.

const CARD_TAG = 'ir-remote-card';
const VERSION_QUERY = new URL(import.meta.url).search;
let artPromise = null;
let ART = null;

function loadArt() {
  if (!artPromise) {
    artPromise = import(new URL(`./ir-device-art.js${VERSION_QUERY}`, import.meta.url).href)
      .then((mod) => { ART = mod; return mod; })
      .catch((err) => { artPromise = null; throw err; });
  }
  return artPromise;
}

function escapeText(value) {
  return String(value ?? '');
}

function formatRelative(iso) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 8) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function countLearned(remote) {
  const buttons = (remote?.buttons || []).filter((b) => b.kind !== 'divider');
  const learned = buttons.filter((b) => Boolean(b.signal)).length;
  return { total: buttons.length, learned };
}

// Fixed heat levels of an oil radiator (Dreo OH521: H1 600 W, H2 900 W, H3 1500 W).
const HEAT_LEVELS = [
  { code: 'H1', label: 'Low', watts: 600 },
  { code: 'H2', label: 'Medium', watts: 900 },
  { code: 'H3', label: 'High', watts: 1500 },
];

function isPowerButton(btn) {
  const hay = `${btn?.id || ''} ${btn?.label || ''}`.toLowerCase();
  return hay.includes('power') || /\bpwr\b/.test(hay);
}

function formatWatts(value) {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value < 10) return (Math.round(value * 10) / 10).toFixed(1);
  return Math.round(value).toLocaleString();
}

function formatClock(iso) {
  const ts = Date.parse(iso || '');
  if (Number.isNaN(ts)) return '';
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// Plain-language status for a smart-plug-linked remote (see power_link.py for states).
function describePlug(link) {
  const heater = link.profile === 'heater';
  const since = link.since ? `since ${formatClock(link.since)}` : '';
  const startedAgo = link.since ? (Date.now() - Date.parse(link.since)) / 1000 : Infinity;
  let title = 'Checking…';
  let sub = '';
  let tone = '';
  let heat = 'off';
  switch (link.state) {
    case 'heating':
      title = `Heating · ${link.level_label || 'On'}`;
      sub = [link.mode, since].filter(Boolean).join(' · ');
      heat = String(HEAT_LEVELS.findIndex((l) => l.code === link.level) + 1 || 3);
      break;
    case 'idle':
      heat = 'idle';
      if (!link.confirmed && startedAgo < 120) {
        title = 'Starting…';
        sub = 'Waiting for the heater';
      } else {
        title = heater ? 'Holding temperature' : 'On';
        sub = [link.mode || 'On', 'not heating', since].filter(Boolean).join(' · ');
      }
      break;
    case 'running':
      title = 'On';
      sub = since;
      heat = 'idle';
      break;
    case 'standby':
      title = 'Off';
      sub = 'Standby, plug on';
      break;
    case 'cut':
      title = 'Off';
      sub = 'Power cut at the plug';
      break;
    default:
      break;
  }
  if (link.ir_missed) {
    sub = 'The remote signal did not reach it';
    tone = 'warn';
  }
  if (link.plug === 'offline') {
    sub = 'Smart plug offline';
    tone = 'warn';
  }
  return { title, sub, tone, heat };
}

const REMOTE_CSS = `
:host {
  display: block;
  container-type: inline-size;
  --ir-accent: #E87B35;
  --ir-surface: var(--ha-card-background, var(--card-background-color, #1c1f24));
  --ir-ink: var(--primary-text-color, #eef1f5);
  --ir-muted: var(--secondary-text-color, #9aa4b2);
  --ir-line: var(--divider-color, rgba(128, 128, 128, 0.2));
  --ir-ok: var(--success-color, #3fa76a);
  --ir-err: var(--error-color, #e5484d);
  --ir-radius: var(--restore-card-border-radius, var(--ha-card-border-radius, 16px));
  font-family: var(--ha-font-family-body, Roboto, "Noto Sans", system-ui, sans-serif);
  color: var(--ir-ink);
  -webkit-font-smoothing: antialiased;
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button { font-family: inherit; }
ha-icon { display: inline-flex; flex: none; }
:focus-visible { outline: 2px solid var(--ir-accent); outline-offset: 2px; }

.ir-card-wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border-radius: var(--ir-radius);
  background: var(--ir-surface);
  border: var(--restore-card-border-width, var(--ha-card-border-width, 1px)) solid var(--ha-card-border-color, var(--ir-line));
  box-shadow: var(--restore-card-box-shadow, var(--ha-card-box-shadow, none));
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  height: 100%;
}
:host([embedded="plain"]) .ir-card-wrap {
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
}

.ir-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}
.ir-head-left {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}
.ir-badge {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex: none;
  color: var(--ir-accent);
  background: color-mix(in srgb, var(--ir-accent) 14%, transparent);
}
.ir-badge ha-icon { --mdc-icon-size: 20px; }

.ir-title-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ir-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 20px;
  letter-spacing: -0.015em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-sub {
  margin: 0;
  font-size: 12.5px;
  line-height: 17px;
  color: var(--ir-muted);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-variant-numeric: tabular-nums;
}
.ir-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ir-ok);
  flex: none;
}
.ir-dot[data-online="false"] {
  background: var(--ir-err);
}
.ir-draft-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  color: var(--warning-color, #d97706);
  background: color-mix(in srgb, var(--warning-color, #d97706) 15%, transparent);
}

.ir-head-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
  position: relative;
}
.ir-icon-btn {
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--ir-ink) 11%, transparent);
  background: color-mix(in srgb, var(--ir-ink) 4%, transparent);
  color: var(--ir-muted);
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background 150ms ease, color 150ms ease;
}
.ir-icon-btn ha-icon { --mdc-icon-size: 18px; }
.ir-icon-btn:hover {
  color: var(--ir-ink);
  background: color-mix(in srgb, var(--ir-ink) 9%, transparent);
}

/* Action popover menu */
.ir-menu {
  position: absolute;
  top: 40px;
  right: 0;
  z-index: 20;
  min-width: 192px;
  padding: 6px;
  border-radius: 12px;
  background: var(--ha-dialog-surface-background, var(--ir-surface));
  border: 1px solid color-mix(in srgb, var(--ir-ink) 14%, transparent);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ir-menu-item {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ir-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  padding: 8px 10px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
}
.ir-menu-item ha-icon { --mdc-icon-size: 17px; color: var(--ir-muted); }
.ir-menu-item:hover { background: color-mix(in srgb, var(--ir-ink) 8%, transparent); }
.ir-menu-item.danger { color: var(--ir-err); }
.ir-menu-item.danger ha-icon { color: var(--ir-err); }
.ir-menu-sep { height: 1px; margin: 4px 6px; background: var(--ir-line); }

/* Responsive Body: stacked on narrow gallery tiles, split hero+keypad on wide standalone cards */
.ir-body {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  flex: 1 1 auto;
  align-items: stretch;
}
@container (min-width: 470px) {
  .ir-body[data-has-visual="true"] {
    grid-template-columns: minmax(176px, 0.86fr) minmax(0, 1.14fr);
    gap: 16px;
    align-items: center;
  }
}

/* Architectural Device Visual Stage (OpenGarden-inspired) */
.ir-visual-stage {
  position: relative;
  border-radius: 13px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 112px;
  padding: 8px 10px;
  background:
    radial-gradient(
      ellipse 78% 60% at 50% 42%,
      color-mix(in srgb, var(--ir-accent) var(--ir-glow, 9%), transparent),
      transparent 74%
    ),
    var(--soft-recess, color-mix(in srgb, var(--ir-ink) 4.5%, var(--ir-surface)));
  border: 1px solid color-mix(in srgb, var(--ir-ink) 8%, transparent);
  transition: background 220ms ease;
}
@container (min-width: 470px) {
  .ir-body[data-has-visual="true"] .ir-visual-stage {
    min-height: 224px;
    height: 100%;
    padding: 14px;
  }
}
.ir-visual-stage[data-has-image="true"][data-fit="cover"] {
  padding: 0;
}
.ir-card-wrap[data-firing="true"] .ir-visual-stage {
  --ir-glow: 24%;
}

.ir-art-svg {
  width: 100%;
  max-width: 214px;
  height: auto;
  display: block;
  color: var(--ir-ink);
}
.ir-art-glow {
  transition: opacity 200ms ease-out;
}
.ir-card-wrap[data-firing="true"] .ir-art-glow {
  opacity: 1 !important;
}

/* Subtle AeroGarden-style ambient animations for device illustrations */
.ir-anim-breathe {
  animation: ir-breathe 5.4s ease-in-out infinite;
  transform-box: fill-box;
  transform-origin: center;
}
.ir-anim-shimmer {
  animation: ir-shimmer 4.4s ease-in-out infinite;
}
.ir-anim-flow-l {
  stroke-dasharray: 28 18;
  animation: ir-flow-out 3.8s linear infinite;
  opacity: 0.56;
}
.ir-anim-flow-r {
  stroke-dasharray: 28 18;
  animation: ir-flow-out 3.8s linear infinite;
  opacity: 0.56;
}
.ir-anim-float-1 {
  animation: ir-float-drift 4.8s ease-in-out infinite;
}
.ir-anim-float-2 {
  animation: ir-float-drift 5.6s ease-in-out 1.4s infinite;
}
@keyframes ir-breathe {
  0%, 100% { opacity: 0.42; transform: scale(0.985); }
  50% { opacity: 0.86; transform: scale(1.015); }
}
@keyframes ir-shimmer {
  0%, 100% { opacity: 0.35; transform: translateY(1px); }
  50% { opacity: 0.78; transform: translateY(-2px); }
}
@keyframes ir-flow-out {
  0% { stroke-dashoffset: 46; opacity: 0.32; }
  45% { opacity: 0.72; }
  100% { stroke-dashoffset: 0; opacity: 0.32; }
}
@keyframes ir-float-drift {
  0%, 100% { opacity: 0.25; transform: translate(0, 1.5px); }
  50% { opacity: 0.78; transform: translate(0, -2.5px); }
}

/* Live heater art driven by a linked smart plug (.ir-visual-stage[data-heat]) */
.ir-heat-seg, .ir-heat-readout, .ir-heat-ambient, .ir-heat-waves, .ir-heat-aura {
  transition: opacity 420ms ease;
}
.ir-visual-stage[data-heat] .ir-heat-waves {
  animation: ir-heat-rise var(--ir-rise, 3.2s) ease-in-out infinite;
  transform-box: fill-box;
}
.ir-visual-stage[data-heat="off"] { --ir-glow: 0%; }
.ir-visual-stage[data-heat="off"] .ir-heat-readout,
.ir-visual-stage[data-heat="off"] .ir-heat-seg { opacity: 0.08; }
.ir-visual-stage[data-heat="off"] .ir-heat-ambient { opacity: 0.14; }
.ir-visual-stage[data-heat="off"] .ir-heat-waves,
.ir-visual-stage[data-heat="off"] .ir-heat-aura,
.ir-visual-stage[data-heat="idle"] .ir-heat-waves { opacity: 0; animation: none; }
.ir-visual-stage[data-heat="idle"] { --ir-glow: 5%; }
.ir-visual-stage[data-heat="idle"] .ir-heat-seg { opacity: 0.14; }
.ir-visual-stage[data-heat="idle"] .ir-heat-aura { opacity: 0.1; }
.ir-visual-stage[data-heat="1"] { --ir-glow: 12%; --ir-wave: 0.42; --ir-rise: 4.2s; }
.ir-visual-stage[data-heat="2"] { --ir-glow: 17%; --ir-wave: 0.62; --ir-rise: 3.4s; }
.ir-visual-stage[data-heat="3"] { --ir-glow: 24%; --ir-wave: 0.86; --ir-rise: 2.6s; }
.ir-visual-stage[data-heat="1"] .ir-heat-seg-2,
.ir-visual-stage[data-heat="1"] .ir-heat-seg-3,
.ir-visual-stage[data-heat="2"] .ir-heat-seg-3 { opacity: 0.14; }
.ir-visual-stage[data-heat="1"] .ir-heat-aura { opacity: 0.4; }
.ir-visual-stage[data-heat="2"] .ir-heat-aura { opacity: 0.58; }
.ir-visual-stage[data-heat="3"] .ir-heat-aura { opacity: 0.8; }
@keyframes ir-heat-rise {
  0% { opacity: 0; transform: translateY(3px); }
  40% { opacity: var(--ir-wave, 0.6); }
  100% { opacity: 0; transform: translateY(-4px); }
}

/* Smart-plug status panel */
.ir-plug {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 13px;
  background: var(--soft-recess, color-mix(in srgb, var(--ir-ink) 4%, var(--ir-surface)));
  border: 1px solid color-mix(in srgb, var(--ir-ink) 8%, transparent);
  font-variant-numeric: tabular-nums;
}
.ir-plug-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}
.ir-plug-state {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.ir-plug-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex: none;
  background: color-mix(in srgb, var(--ir-ink) 26%, transparent);
  transition: background 300ms ease, box-shadow 300ms ease;
}
.ir-plug[data-state="heating"] .ir-plug-dot {
  background: var(--ir-accent);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--ir-accent) 22%, transparent);
  animation: ir-plug-pulse 2.4s ease-in-out infinite;
}
.ir-plug[data-state="idle"] .ir-plug-dot,
.ir-plug[data-state="running"] .ir-plug-dot { background: var(--ir-ok); }
.ir-plug[data-state="cut"] .ir-plug-dot { background: var(--ir-err); }
@keyframes ir-plug-pulse {
  0%, 100% { box-shadow: 0 0 0 3px color-mix(in srgb, var(--ir-accent) 16%, transparent); }
  50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--ir-accent) 28%, transparent); }
}
.ir-plug-text { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.ir-plug-title {
  font-size: 15px;
  font-weight: 600;
  line-height: 19px;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-plug-sub {
  font-size: 12px;
  line-height: 16px;
  color: var(--ir-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-plug-sub[data-tone="warn"] { color: var(--warning-color, #d97706); }
.ir-plug-watts {
  display: flex;
  align-items: baseline;
  gap: 3px;
  flex: none;
}
.ir-plug-watts .num {
  font-size: 24px;
  font-weight: 600;
  line-height: 26px;
  letter-spacing: -0.02em;
}
.ir-plug-watts .unit { font-size: 12.5px; color: var(--ir-muted); font-weight: 500; }
.ir-plug-meter {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.ir-plug-seg { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.ir-plug-seg .bar {
  height: 6px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--ir-ink) 10%, transparent);
  transition: background 360ms ease;
}
.ir-plug-seg[data-lit="true"] .bar {
  background: linear-gradient(90deg, color-mix(in srgb, var(--ir-accent) 70%, #F7C04A), var(--ir-accent));
}
.ir-plug-seg .lbl {
  font-size: 11px;
  line-height: 13px;
  color: var(--ir-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-plug-seg[data-current="true"] .lbl { color: var(--ir-ink); font-weight: 600; }
.ir-plug-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}
.ir-plug-meta {
  font-size: 12px;
  line-height: 16px;
  color: var(--ir-muted);
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ir-plug-btn {
  appearance: none;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 6px 12px;
  border-radius: 10px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  color: var(--ir-ink);
  background: color-mix(in srgb, var(--ir-ink) 5%, transparent);
  border: 1px solid color-mix(in srgb, var(--ir-ink) 13%, transparent);
  transition: background 150ms ease, border-color 150ms ease;
}
.ir-plug-btn ha-icon { --mdc-icon-size: 16px; color: var(--ir-muted); }
.ir-plug-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--ir-ink) 10%, transparent); }
.ir-plug-btn:disabled { opacity: 0.55; cursor: default; }
.ir-plug-btn[data-kind="cut"] ha-icon { color: var(--ir-err); }
.ir-key[data-power-on="true"] {
  background: color-mix(in srgb, var(--ir-accent) 30%, var(--ir-surface));
  border-color: color-mix(in srgb, var(--ir-accent) 70%, transparent);
}

.ir-custom-img {
  display: block;
  width: 100%;
  max-height: 122px;
  object-fit: contain;
  border-radius: 8px;
}
@container (min-width: 470px) {
  .ir-body[data-has-visual="true"] .ir-custom-img {
    max-height: 214px;
  }
}
.ir-visual-stage[data-fit="cover"] .ir-custom-img {
  height: 100%;
  max-height: 144px;
  object-fit: cover;
  border-radius: 0;
}
@container (min-width: 470px) {
  .ir-body[data-has-visual="true"] .ir-visual-stage[data-fit="cover"] .ir-custom-img {
    max-height: 260px;
  }
}

/* Handset Stage */
.ir-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 12px 10px;
  border-radius: 13px;
  background: var(--soft-recess, color-mix(in srgb, var(--ir-ink) 3.5%, var(--ir-surface)));
  border: 1px solid color-mix(in srgb, var(--ir-ink) 7%, transparent);
}
.ir-body[data-has-visual="true"] .ir-stage {
  background: transparent;
  border: 0;
  padding: 0;
}

/* Physical Handset Shell */
.ir-handset {
  position: relative;
  width: 100%;
  max-width: 256px;
  border-radius: 22px;
  padding: 10px 10px 14px;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ir-ink) 7%, var(--ir-surface)) 0%,
    color-mix(in srgb, var(--ir-ink) 3.5%, var(--ir-surface)) 100%
  );
  border: 1px solid color-mix(in srgb, var(--ir-ink) 13%, transparent);
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}
.ir-handset[data-cols="3"] {
  max-width: 296px;
}
/* Curved metallic wand chassis inspired by Dyson magnetic remotes */
.ir-handset[data-chassis="curved"] {
  max-width: 234px;
  border-radius: 30px;
  padding: 11px 11px 16px;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ir-ink) 11%, var(--ir-surface)) 0%,
    color-mix(in srgb, var(--ir-ink) 5.5%, var(--ir-surface)) 48%,
    color-mix(in srgb, var(--ir-ink) 9%, var(--ir-surface)) 100%
  );
  border: 1px solid color-mix(in srgb, var(--ir-ink) 18%, transparent);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, #ffffff 16%, transparent),
    0 6px 18px -10px color-mix(in srgb, #000000 50%, transparent);
}
.ir-handset[data-chassis="curved"] .ir-bezel {
  border-radius: 20px;
  padding: 9px 8px;
  background: color-mix(in srgb, var(--ir-ink) 3.5%, var(--ir-surface));
}
.ir-handset[data-chassis="curved"] .ir-key {
  border-radius: 999px;
  min-height: 44px;
  padding: 6px 8px;
}
.ir-handset[data-chassis="compact"] {
  max-width: 100%;
  border-radius: 16px;
  padding: 9px 9px 10px;
}
.ir-handset[data-chassis="grid"] {
  max-width: 100%;
  border-radius: 12px;
  padding: 0;
  background: transparent;
  border: 0;
}

/* Top IR Emitter Window & Pulse Waves */
.ir-emitter-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 12px;
}
.ir-handset[data-chassis="grid"] .ir-emitter-bar {
  height: 6px;
}
.ir-lens {
  position: relative;
  width: 32px;
  height: 6px;
  border-radius: 999px;
  background: color-mix(in srgb, #0b0d10 75%, var(--ir-surface));
  display: grid;
  place-items: center;
}
.ir-diode {
  width: 4.5px;
  height: 4.5px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--ir-accent) 42%, #3a1a1a);
  transition: background 140ms ease, box-shadow 140ms ease;
}
.ir-card-wrap[data-firing="true"] .ir-diode {
  background: var(--ir-accent);
  box-shadow: 0 0 8px 2px var(--ir-accent);
}
.ir-waves {
  position: absolute;
  top: -10px;
  left: 50%;
  transform: translateX(-50%);
  width: 54px;
  height: 20px;
  pointer-events: none;
  overflow: visible;
}
.ir-wave {
  fill: none;
  stroke: var(--ir-accent);
  stroke-width: 1.8;
  stroke-linecap: round;
  opacity: 0;
}
.ir-card-wrap[data-firing="true"] .ir-wave-1 {
  animation: ir-pulse 480ms cubic-bezier(0.16, 1, 0.3, 1) 1;
}
.ir-card-wrap[data-firing="true"] .ir-wave-2 {
  animation: ir-pulse 480ms cubic-bezier(0.16, 1, 0.3, 1) 100ms 1;
}
@keyframes ir-pulse {
  0% { opacity: 0.9; transform: translateY(3px) scale(0.85); transform-origin: 27px 18px; }
  100% { opacity: 0; transform: translateY(-4px) scale(1.22); transform-origin: 27px 18px; }
}

/* Satin Recessed Key Bezel */
.ir-bezel {
  position: relative;
  border-radius: 14px;
  padding: 8px;
  background: color-mix(in srgb, var(--ir-ink) 5%, var(--ir-surface));
  border: 1px solid color-mix(in srgb, var(--ir-ink) 9%, transparent);
}
.ir-handset[data-chassis="grid"] .ir-bezel {
  background: transparent;
  border: 0;
  padding: 0;
}

.ir-grid {
  display: grid;
  grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr));
  gap: 7px;
}

.ir-divider {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 2px 2px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ir-muted);
}
.ir-divider::after {
  content: '';
  flex: 1 1 auto;
  height: 1px;
  background: var(--ir-line);
}

/* Tactile Remote Key */
.ir-key {
  position: relative;
  appearance: none;
  border: 1px solid color-mix(in srgb, var(--ir-ink) 12%, transparent);
  background: var(--ir-surface);
  color: var(--ir-ink);
  border-radius: 11px;
  min-height: 48px;
  padding: 7px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  cursor: pointer;
  text-align: center;
  transition:
    transform 110ms ease,
    background-color 150ms ease,
    border-color 150ms ease,
    box-shadow 150ms ease;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.ir-key ha-icon {
  --mdc-icon-size: 19px;
}
.ir-key-label {
  font-size: 11.5px;
  line-height: 14px;
  font-weight: 500;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ir-key[data-span="full"] {
  grid-column: 1 / -1;
  flex-direction: row;
  gap: 8px;
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 12px;
}
.ir-key[data-span="full"] .ir-key-label {
  font-size: 13px;
  font-weight: 600;
}
.ir-key[data-span="2"]:not([data-span="full"]) {
  grid-column: span 2;
}

.ir-key:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ir-accent) 10%, var(--ir-surface));
  border-color: color-mix(in srgb, var(--ir-accent) 40%, transparent);
}
.ir-key:active:not(:disabled) {
  transform: translateY(1px) scale(0.985);
}

/* Primary accent key (e.g. Power) */
.ir-key[data-tone="accent"] {
  background: color-mix(in srgb, var(--ir-accent) 15%, var(--ir-surface));
  border-color: color-mix(in srgb, var(--ir-accent) 42%, transparent);
  color: var(--ir-ink);
}
.ir-key[data-tone="accent"] ha-icon {
  color: var(--ir-accent);
}
.ir-key[data-tone="accent"]:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ir-accent) 23%, var(--ir-surface));
}
.ir-key[data-tone="warm"] {
  background: color-mix(in srgb, #E85D4A 12%, var(--ir-surface));
  border-color: color-mix(in srgb, #E85D4A 38%, transparent);
}
.ir-key[data-tone="warm"] ha-icon {
  color: #E85D4A;
}
.ir-key[data-tone="warm"]:hover:not(:disabled) {
  background: color-mix(in srgb, #E85D4A 20%, var(--ir-surface));
}
.ir-key[data-tone="cool"] {
  background: color-mix(in srgb, #38BDF8 13%, var(--ir-surface));
  border-color: color-mix(in srgb, #38BDF8 40%, transparent);
}
.ir-key[data-tone="cool"] ha-icon {
  color: #38BDF8;
}
.ir-key[data-tone="cool"]:hover:not(:disabled) {
  background: color-mix(in srgb, #38BDF8 21%, var(--ir-surface));
}
.ir-key[data-tone="danger"] ha-icon {
  color: var(--ir-err);
}

/* Unlearned button state */
.ir-key[data-learned="false"] {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--ir-ink) 22%, transparent);
  background: color-mix(in srgb, var(--ir-ink) 2%, transparent);
  color: var(--ir-muted);
}
.ir-key[data-learned="false"]:hover:not(:disabled) {
  border-color: var(--ir-accent);
  color: var(--ir-ink);
  background: color-mix(in srgb, var(--ir-accent) 8%, transparent);
}
.ir-teach-tag {
  position: absolute;
  top: 4px;
  right: 5px;
  font-size: 9.5px;
  font-weight: 600;
  color: var(--ir-accent);
}

.ir-learned-dot {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ir-ok);
}

.ir-key[data-selected="true"] {
  border-style: solid;
  border-color: var(--ir-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ir-accent) 34%, transparent);
  color: var(--ir-ink);
}

.ir-key[data-sending="true"] {
  border-color: var(--ir-accent);
  background: color-mix(in srgb, var(--ir-accent) 24%, var(--ir-surface));
}
.ir-key[data-sent="true"] {
  border-color: var(--ir-ok);
}

/* Footer status bar */
.ir-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  line-height: 16px;
  color: var(--ir-muted);
  font-variant-numeric: tabular-nums;
}
.ir-foot-status {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.ir-foot-status[data-tone="ok"] { color: var(--ir-ok); }
.ir-foot-status[data-tone="error"] { color: var(--ir-err); }
.ir-foot-bridge {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ir-ink) 6%, transparent);
  color: var(--ir-muted);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ir-empty-msg {
  padding: 20px;
  text-align: center;
  color: var(--ir-muted);
  font-size: 13.5px;
}

@media (prefers-reduced-motion: reduce) {
  .ir-card-wrap[data-firing="true"] .ir-wave-1,
  .ir-card-wrap[data-firing="true"] .ir-wave-2,
  .ir-anim-breathe,
  .ir-anim-shimmer,
  .ir-anim-flow-l,
  .ir-anim-flow-r,
  .ir-anim-float-1,
  .ir-anim-float-2,
  .ir-visual-stage[data-heat] .ir-heat-waves,
  .ir-plug[data-state="heating"] .ir-plug-dot {
    animation: none !important;
  }
  .ir-key, .ir-art-glow { transition: none !important; }
}
`;

class IrRemoteCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = null;
    this._hass = null;
    this._remote = null;
    this._bridge = null;
    this._standalone = false;
    this._mode = 'control'; // 'control' | 'wizard' | 'preview'
    this._selectedButtonId = null;
    this._sendingButtonId = null;
    this._sentButtonId = null;
    this._firing = false;
    this._statusText = '';
    this._statusTone = '';
    this._menuOpen = false;
    this._unsub = null;
    this._loadedOnce = false;
    this._renderedSig = '';
    this._outerEl = null;
    this._subTextEl = null;
    this._dotEl = null;
    this._statusEl = null;
    this._keyEls = new Map();
    this._menuEl = null;
    this._moreBtnEl = null;
    this._txQueue = [];
    this._txBusy = false;
    this._fireResetTimer = null;
    this._holdTimer = null;
    this._holdActive = false;
    this._holdStop = null;
    this._suppressClickBtnId = null;
    this._suppressClickUntil = 0;
    this._onWindowBlur = () => this._cancelHold();
    this._plugEls = null;
    this._artStageEl = null;
    this._artReadoutEl = null;
    this._powerKeyEls = [];
    this._powerBusy = false;
    this._energy = { entityId: null, kwh: null, at: 0 };
    this._onDocClick = (ev) => {
      if (this._menuOpen && !ev.composedPath().includes(this.shadowRoot)) {
        this._menuOpen = false;
        this._patchLiveState();
      }
    };
  }

  setConfig(config) {
    if (!config) {
      throw new Error('Invalid configuration for ir-remote-card.');
    }
    const prevId = this._config?.remote_id;
    this._config = { ...config };
    this._standalone = true;
    loadArt().then(() => this._syncOrRender()).catch(() => {});
    if (this._config.remote_id !== prevId) {
      this._loadedOnce = false;
    }
    if (this._hass && this._config.remote_id) {
      this._loadStandalone();
    } else {
      this._render();
    }
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._standalone && (first || !this._loadedOnce)) {
      this._loadStandalone();
      return;
    }
    if (this._subTextEl && this._remote) {
      const nextSub = this._buildSubtitle() || 'No bridge assigned';
      if (this._subTextEl.textContent !== nextSub) {
        this._subTextEl.textContent = nextSub;
      }
    }
    this._patchPower();
  }

  set data(payload) {
    this._standalone = false;
    this._remote = payload?.remote || null;
    this._bridge = payload?.bridge || null;
    this._mode = payload?.mode || 'control';
    this._selectedButtonId = payload?.selectedButtonId || null;
    this._callbacks = payload?.callbacks || null;
    if (payload?.hass) this._hass = payload.hass;
    if (!ART) {
      loadArt().then(() => { this._renderedSig = ''; this._render(); }).catch(() => {});
    }
    this._syncOrRender();
  }

  _structureSignature() {
    const r = this._remote;
    if (!r) return 'empty';
    const isPlain = this.getAttribute('embedded') === 'plain';
    return JSON.stringify({
      standalone: this._standalone,
      mode: this._mode,
      isPlain,
      hasCallbacks: Boolean(this._callbacks),
      artReady: Boolean(ART?.renderDeviceSvgMarkup),
      id: r.id || '',
      name: r.name || '',
      area: r.area || '',
      icon: r.icon || '',
      accent: r.accent || '',
      device_type: r.device_type || '',
      visual_mode: r.visual_mode || 'svg',
      custom_image: r.custom_image ? `${r.custom_image.length}:${r.custom_image.slice(0, 32)}` : '',
      image_fit: r.image_fit || 'contain',
      columns: r.columns >= 3 ? 3 : 2,
      chassis: r.chassis || 'handset',
      deployed: r.deployed !== false,
      show_bridge_sensors: r.show_bridge_sensors !== false,
      plug: r.power_link
        ? [r.power_link.switch_entity_id, r.power_link.profile, Boolean(r.power_link.energy_entity_id)]
        : null,
      bridge_name: this._bridge?.name || '',
      buttons: (r.buttons || []).map((b) => [
        b.id, b.kind || 'button', b.label || '', b.sublabel || '',
        b.icon || '', b.span || 1, b.tone || 'default', Boolean(b.signal),
      ]),
    });
  }

  _syncOrRender() {
    const sig = this._structureSignature();
    if (sig === this._renderedSig && this._outerEl && this._outerEl.isConnected) {
      this._patchLiveState();
      return;
    }
    this._render();
  }

  _buildStatusText() {
    if (this._statusText) return this._statusText;
    const remote = this._remote;
    if (!remote) return '';
    const { learned, total } = countLearned(remote);
    if (remote.last_sent?.label && remote.last_sent?.at) {
      return `Last sent ${remote.last_sent.label}, ${formatRelative(remote.last_sent.at)}`;
    }
    if (total === 0) return 'No buttons added yet';
    if (learned === total) return `${total} button${total === 1 ? '' : 's'} ready`;
    return `${learned} of ${total} learned`;
  }

  _patchLiveState() {
    if (!this._outerEl || !this._outerEl.isConnected) {
      this._render();
      return;
    }
    this._outerEl.dataset.firing = String(Boolean(this._firing));
    if (this._dotEl) {
      this._dotEl.dataset.online = this._bridge ? String(Boolean(this._bridge.online)) : 'false';
    }
    if (this._subTextEl) {
      const nextSub = this._buildSubtitle() || 'No bridge assigned';
      if (this._subTextEl.textContent !== nextSub) this._subTextEl.textContent = nextSub;
    }
    if (this._statusEl) {
      this._statusEl.textContent = this._buildStatusText();
      if (this._statusText && this._statusTone) {
        this._statusEl.dataset.tone = this._statusTone;
      } else {
        delete this._statusEl.dataset.tone;
      }
    }
    if (this._menuEl) {
      this._menuEl.hidden = !this._menuOpen;
    }
    if (this._moreBtnEl) {
      this._moreBtnEl.setAttribute('aria-expanded', String(this._menuOpen));
    }
    for (const [btnId, keyEl] of this._keyEls.entries()) {
      if (this._mode === 'wizard' && this._selectedButtonId === btnId) {
        keyEl.dataset.selected = 'true';
      } else {
        delete keyEl.dataset.selected;
      }
      if (this._sendingButtonId === btnId) keyEl.dataset.sending = 'true';
      else delete keyEl.dataset.sending;
      if (this._sentButtonId === btnId) keyEl.dataset.sent = 'true';
      else delete keyEl.dataset.sent;
    }
    this._patchPower();
  }

  static getConfigElement() {
    return document.createElement('ir-remote-card-editor');
  }

  static getStubConfig() {
    return { remote_id: '' };
  }

  getCardSize() {
    return 5;
  }

  connectedCallback() {
    document.addEventListener('click', this._onDocClick);
    window.addEventListener('blur', this._onWindowBlur);
    if (!ART) loadArt().then(() => this._render()).catch(() => {});
    if (this._standalone && this._hass && !this._loadedOnce) {
      this._loadStandalone();
    }
    this._render();
  }

  disconnectedCallback() {
    this._cancelHold();
    document.removeEventListener('click', this._onDocClick);
    window.removeEventListener('blur', this._onWindowBlur);
    if (this._unsub) {
      try { this._unsub(); } catch { /* ignore */ }
      this._unsub = null;
    }
  }

  async _loadStandalone() {
    if (!this._hass || !this._config?.remote_id) return;
    this._loadedOnce = true;
    try {
      const res = await this._hass.callWS({ type: 'rf_dashboard/ir/list' });
      this._applyListResult(res);
      if (!this._unsub && this._hass.connection?.subscribeMessage) {
        this._unsub = await this._hass.connection.subscribeMessage(
          (ev) => this._applyListResult(ev),
          { type: 'rf_dashboard/ir/subscribe' },
        );
      }
    } catch (err) {
      this._statusText = err?.message || 'Could not load remote';
      this._statusTone = 'error';
      this._render();
    }
  }

  _applyListResult(res) {
    const remotes = res?.remotes || [];
    const bridges = res?.bridges || [];
    const found = remotes.find((r) => r.id === this._config?.remote_id) || null;
    this._remote = found;
    this._bridge = found
      ? bridges.find((b) => b.bridge_id === found.bridge_id) || bridges[0] || null
      : null;
    this._syncOrRender();
  }

  async _handleKeyPress(btn) {
    if (this._mode === 'wizard') {
      this._callbacks?.onSelectButton?.(btn.id);
      return;
    }
    if (this._mode === 'preview') {
      if (btn.signal) await this._transmit(btn);
      return;
    }
    if (!btn.signal) {
      if (this._callbacks?.onTeachButton) {
        this._callbacks.onTeachButton(this._remote, btn);
      } else {
        this._statusText = `${btn.label} is not learned yet — teach it in the IR tab`;
        this._statusTone = '';
        this._patchLiveState();
      }
      return;
    }
    const link = this._remote?.power_link;
    if (link && this._mode === 'control') {
      if (isPowerButton(btn)) {
        await this._powerAction(link.on ? 'off' : 'on');
        return;
      }
      if (link.state === 'cut') {
        this._statusText = 'No power at the plug. Tap Power to switch it on first';
        this._statusTone = 'error';
        this._patchLiveState();
        return;
      }
    }
    await this._transmit(btn);
  }

  // ---- Smart plug (power link) -------------------------------------------------

  async _powerAction(action) {
    if (!this._hass || !this._remote || this._powerBusy) return;
    const labels = {
      on: 'Switching on…',
      off: this._remote.power_link?.cuts_power ? 'Switching off and cutting power…' : 'Switching off…',
      plug_off: 'Cutting power at the plug…',
      plug_on: 'Restoring power at the plug…',
    };
    this._powerBusy = true;
    this._statusText = labels[action] || 'Working…';
    this._statusTone = '';
    this._patchLiveState();
    try {
      const res = await this._hass.callWS({
        type: 'rf_dashboard/ir/power',
        remote_id: this._remote.id,
        action,
      });
      if (res && this._remote) this._remote = { ...this._remote, power_link: res };
      const done = { on: 'Switched on', off: 'Switched off', plug_off: 'Power cut at the plug', plug_on: 'Plug power restored' };
      this._statusText = `${done[action] || 'Done'}, just now`;
      this._statusTone = 'ok';
    } catch (err) {
      this._statusText = err?.message || 'Could not switch the heater';
      this._statusTone = 'error';
    } finally {
      this._powerBusy = false;
      this._patchLiveState();
    }
  }

  _plugWatts(link) {
    const live = this._liveNumericState(link?.power_entity_id);
    return live ? live.value : null;
  }

  async _refreshEnergy(link) {
    const eid = link?.energy_entity_id;
    if (!eid || !this._hass?.callWS) return;
    const now = Date.now();
    if (this._energy.entityId === eid && now - this._energy.at < 600_000) return;
    this._energy = { entityId: eid, kwh: this._energy.entityId === eid ? this._energy.kwh : null, at: now };
    try {
      const res = await this._hass.callWS({
        type: 'recorder/statistic_during_period',
        statistic_id: eid,
        calendar: { period: 'day' },
        types: ['change'],
      });
      const kwh = Number(res?.change);
      this._energy.kwh = Number.isFinite(kwh) ? kwh : null;
      this._patchPower();
    } catch {
      this._energy.kwh = null;
    }
  }

  _buildPlugPanel(link) {
    const heater = link.profile === 'heater';
    const panel = document.createElement('div');
    panel.className = 'ir-plug';

    const main = document.createElement('div');
    main.className = 'ir-plug-main';
    const stateBox = document.createElement('div');
    stateBox.className = 'ir-plug-state';
    const dot = document.createElement('span');
    dot.className = 'ir-plug-dot';
    const text = document.createElement('div');
    text.className = 'ir-plug-text';
    const title = document.createElement('div');
    title.className = 'ir-plug-title';
    const sub = document.createElement('div');
    sub.className = 'ir-plug-sub';
    text.append(title, sub);
    stateBox.append(dot, text);

    const watts = document.createElement('div');
    watts.className = 'ir-plug-watts';
    const num = document.createElement('span');
    num.className = 'num';
    const unit = document.createElement('span');
    unit.className = 'unit';
    unit.textContent = 'W';
    watts.append(num, unit);
    main.append(stateBox, watts);
    panel.appendChild(main);

    const segs = [];
    if (heater) {
      const meter = document.createElement('div');
      meter.className = 'ir-plug-meter';
      meter.setAttribute('aria-hidden', 'true');
      for (const lvl of HEAT_LEVELS) {
        const seg = document.createElement('div');
        seg.className = 'ir-plug-seg';
        const bar = document.createElement('span');
        bar.className = 'bar';
        const lbl = document.createElement('span');
        lbl.className = 'lbl';
        lbl.textContent = `${lvl.label} · ${lvl.watts} W`;
        seg.append(bar, lbl);
        meter.appendChild(seg);
        segs.push(seg);
      }
      panel.appendChild(meter);
    }

    const foot = document.createElement('div');
    foot.className = 'ir-plug-foot';
    const meta = document.createElement('span');
    meta.className = 'ir-plug-meta';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ir-plug-btn';
    const btnIcon = document.createElement('ha-icon');
    const btnLabel = document.createElement('span');
    btn.append(btnIcon, btnLabel);
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const current = this._remote?.power_link;
      this._powerAction(current?.plug === 'off' ? 'plug_on' : 'plug_off');
    });
    foot.append(meta, btn);
    panel.appendChild(foot);

    this._plugEls = { panel, title, sub, num, segs, meta, btn, btnIcon, btnLabel };
    return panel;
  }

  _patchPower() {
    const link = this._remote?.power_link;
    if (!link) return;
    const view = describePlug(link);
    const watts = this._plugWatts(link);

    if (this._artStageEl) {
      this._artStageEl.dataset.heat = view.heat;
      if (this._artReadoutEl) {
        let readout = '';
        if (link.state === 'heating') readout = link.level || '';
        else if (view.heat === 'idle' && link.mode === 'ECO') readout = 'ECO';
        if (this._artReadoutEl.textContent !== readout) this._artReadoutEl.textContent = readout;
      }
    }
    for (const key of this._powerKeyEls) {
      key.dataset.powerOn = String(Boolean(link.on));
    }

    const els = this._plugEls;
    if (!els) return;
    els.panel.dataset.state = link.state || 'unknown';
    if (els.title.textContent !== view.title) els.title.textContent = view.title;
    if (els.sub.textContent !== view.sub) els.sub.textContent = view.sub;
    if (view.tone) els.sub.dataset.tone = view.tone;
    else delete els.sub.dataset.tone;
    const wattsText = formatWatts(watts);
    if (els.num.textContent !== wattsText) els.num.textContent = wattsText;

    const level = link.state === 'heating' ? HEAT_LEVELS.findIndex((l) => l.code === link.level) + 1 : 0;
    els.segs.forEach((seg, idx) => {
      seg.dataset.lit = String(idx < level);
      seg.dataset.current = String(idx + 1 === level);
    });

    const metaParts = [];
    if (this._energy.entityId === link.energy_entity_id && this._energy.kwh !== null) {
      const kwh = this._energy.kwh;
      metaParts.push(`Today ${kwh < 10 ? kwh.toFixed(1) : Math.round(kwh)} kWh`);
    }
    if (link.plug_name) metaParts.push(link.plug_name);
    const metaText = metaParts.join(' · ');
    if (els.meta.textContent !== metaText) els.meta.textContent = metaText;

    const cut = link.plug === 'off';
    els.btn.dataset.kind = cut ? 'restore' : 'cut';
    els.btn.disabled = this._powerBusy || link.plug === 'offline';
    els.btnIcon.setAttribute('icon', cut ? 'mdi:power-plug-outline' : 'mdi:power-plug-off-outline');
    els.btnLabel.textContent = cut ? 'Restore power' : 'Cut power';
    els.btn.title = cut
      ? 'Switch the plug back on (the heater stays off until you press Power)'
      : 'Switch the plug off: the heater is off for sure';

    this._refreshEnergy(link);
  }

  _isRepeatableButton(btn) {
    if (!btn || !btn.signal) return false;
    const hay = `${btn.id || ''} ${btn.label || ''}`.toLowerCase();
    // Never auto-repeat toggle, mode, or discrete power buttons on hold
    if (/\b(power|pwr|mute|mode|cool_mode|oscillat|rotate|timer|display|direct|spread|focus|diffused|auto|sleep|night|input|source|home|menu|back|ok|select|stop|play|pause|dock|clean)\b/.test(hay)) {
      return false;
    }
    return /[+\-−]|(\b(up|down|plus|minus|increase|decrease|brighter|dimmer|warmer|cooler|faster|slower|left|right|vol|ch)\b)|_(up|down|plus|minus)\b/.test(hay);
  }

  _cancelHold() {
    if (this._holdTimer) {
      clearTimeout(this._holdTimer);
      this._holdTimer = null;
    }
    if (this._holdStop) {
      const stop = this._holdStop;
      this._holdStop = null;
      stop();
    }
    this._holdActive = false;
  }

  async _sendOne(btn) {
    if (!this._hass || !this._remote) return false;
    const bridgeId = this._remote.bridge_id || this._bridge?.bridge_id || null;

    this._sendingButtonId = btn.id;
    this._sentButtonId = null;
    this._firing = false;
    this._statusText = this._holdActive ? `Holding ${btn.label}…` : `Sending ${btn.label}…`;
    this._statusTone = '';
    this._patchLiveState();

    try {
      const payload = this._mode === 'preview'
        ? {
            type: 'rf_dashboard/ir/send',
            bridge_id: bridgeId,
            signal: btn.signal,
            repeats: btn.repeats || 1,
          }
        : {
            type: 'rf_dashboard/ir/send',
            remote_id: this._remote.id,
            button_id: btn.id,
            bridge_id: bridgeId,
          };
      await this._hass.callWS(payload);
      this._sendingButtonId = null;
      this._sentButtonId = btn.id;
      this._firing = true;
      this._statusText = this._holdActive ? `Repeating ${btn.label}…` : `Sent ${btn.label}, just now`;
      this._statusTone = 'ok';
      this._patchLiveState();

      clearTimeout(this._fireResetTimer);
      const firedBtnId = btn.id;
      this._fireResetTimer = setTimeout(() => {
        if (this._sentButtonId === firedBtnId) {
          this._sentButtonId = null;
          this._firing = false;
          this._patchLiveState();
        }
      }, 480);
      return true;
    } catch (err) {
      this._sendingButtonId = null;
      this._firing = false;
      this._statusText = err?.message || `Failed to send ${btn.label}`;
      this._statusTone = 'error';
      this._patchLiveState();
      return false;
    }
  }

  async _startHoldRepeat(btn) {
    // Runs 1 command at a time while held (no pre-buffering!), so releasing
    // stops immediately on the exact step without overshooting.
    let active = true;
    this._holdActive = true;
    this._suppressClickBtnId = btn.id;
    this._suppressClickUntil = Date.now() + 60_000;
    this._txQueue.length = 0;
    this._holdStop = () => {
      active = false;
      this._suppressClickUntil = Date.now() + 350;
    };

    let steps = 0;
    const maxSteps = 15;
    while (active && steps < maxSteps) {
      const ok = await this._sendOne(btn);
      steps += 1;
      if (!ok || !active) break;
    }

    this._holdActive = false;
    this._holdStop = null;
    if (steps > 0 && this._statusTone === 'ok') {
      this._statusText = `Sent ${btn.label} ×${steps}, just now`;
      this._patchLiveState();
    }
  }

  async _transmit(btn) {
    if (!this._hass || !this._remote) return;
    if (this._txQueue.length >= 4) return;
    this._txQueue.push(btn);

    if (!this._txBusy) {
      await this._drainTxQueue();
    } else {
      this._statusText = `Queued ${btn.label} (${this._txQueue.length})…`;
      this._statusTone = '';
      this._patchLiveState();
    }
  }

  async _drainTxQueue() {
    if (this._txBusy) return;
    this._txBusy = true;
    try {
      while (this._txQueue.length > 0 && !this._holdActive) {
        const btn = this._txQueue.shift();
        const ok = await this._sendOne(btn);
        if (!ok) {
          this._txQueue.length = 0;
          break;
        }
      }
    } finally {
      this._txBusy = false;
    }
  }

  _liveNumericState(entityId) {
    if (!entityId || !this._hass?.states) return null;
    const st = this._hass.states[entityId];
    if (!st || st.state === 'unavailable' || st.state === 'unknown') return null;
    const num = Number(st.state);
    if (!Number.isFinite(num)) return null;
    return { value: num, unit: st.attributes?.unit_of_measurement || '' };
  }

  _buildSubtitle() {
    const parts = [];
    const remoteArea = (this._remote?.area || '').trim();
    if (remoteArea) parts.push(remoteArea);

    if (this._remote?.show_bridge_sensors !== false) {
      let tempVal = null;
      let tempUnit = '';
      let humVal = null;

      // 1. Prefer the remote's own room climate (from HA Area / Smart Room sensors)
      const rc = this._remote?.room_climate;
      if (rc) {
        const liveT = this._liveNumericState(rc.temperature_entity_id);
        if (liveT) {
          tempVal = liveT.value;
          tempUnit = liveT.unit || rc.temperature_unit || '';
        } else if (rc.temperature !== undefined) {
          tempVal = Number(rc.temperature);
          tempUnit = rc.temperature_unit || '';
        }

        const liveH = this._liveNumericState(rc.humidity_entity_id);
        if (liveH) {
          humVal = liveH.value;
        } else if (rc.humidity !== undefined) {
          humVal = Number(rc.humidity);
        }
      }

      // 2. Only fall back to bridge telemetry if remote has no area or is in the same room as the bridge
      const bridgeArea = (this._bridge?.area || '').trim();
      const sameRoomAsBridge = !remoteArea || (bridgeArea && remoteArea.toLowerCase() === bridgeArea.toLowerCase());
      const tel = this._bridge?.telemetry;
      if (sameRoomAsBridge && tel) {
        if (tempVal === null && tel.temperature !== undefined) {
          const num = Number(tel.temperature);
          if (Number.isFinite(num)) {
            tempVal = num;
            tempUnit = tel.temperature_unit || '';
          }
        }
        if (humVal === null && tel.humidity !== undefined) {
          const num = Number(tel.humidity);
          if (Number.isFinite(num)) humVal = num;
        }
      }

      if (tempVal !== null && Number.isFinite(tempVal)) {
        parts.push(`${Math.round(tempVal * 10) / 10}${tempUnit}`);
      }
      if (humVal !== null && Number.isFinite(humVal)) {
        parts.push(`${Math.round(humVal)}%`);
      }
    }
    if (!parts.length && this._bridge?.name) parts.push(this._bridge.name);
    return parts.join(', ');
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) return;

    this._renderedSig = this._structureSignature();
    this._outerEl = null;
    this._subTextEl = null;
    this._dotEl = null;
    this._statusEl = null;
    this._menuEl = null;
    this._moreBtnEl = null;
    this._txQueue = [];
    this._txBusy = false;
    this._fireResetTimer = null;
    this._holdTimer = null;
    this._holdActive = false;
    this._holdStop = null;
    this._suppressClickBtnId = null;
    this._suppressClickUntil = 0;
    this._onWindowBlur = () => this._cancelHold();
    this._keyEls = new Map();
    this._plugEls = null;
    this._artStageEl = null;
    this._artReadoutEl = null;
    this._powerKeyEls = [];

    const style = document.createElement('style');
    style.textContent = REMOTE_CSS;

    const remote = this._remote;
    if (!remote) {
      const wrap = document.createElement(this._standalone ? 'ha-card' : 'div');
      wrap.className = 'ir-card-wrap';
      const empty = document.createElement('div');
      empty.className = 'ir-empty-msg';
      empty.textContent = this._standalone
        ? (this._config?.remote_id
            ? `Remote "${this._config.remote_id}" was not found.`
            : 'Choose a virtual remote in the card settings.')
        : 'No remote selected.';
      wrap.appendChild(empty);
      this._outerEl = wrap;
      root.replaceChildren(style, wrap);
      return;
    }

    this.style.setProperty('--ir-accent', remote.accent || '#E87B35');
    const isPlain = this.getAttribute('embedded') === 'plain';

    const outer = document.createElement(this._standalone ? 'ha-card' : 'div');
    outer.className = 'ir-card-wrap';
    outer.dataset.firing = String(Boolean(this._firing));
    this._outerEl = outer;

    // Header
    if (!isPlain) {
      const head = document.createElement('div');
      head.className = 'ir-head';

      const left = document.createElement('div');
      left.className = 'ir-head-left';

      const badge = document.createElement('div');
      badge.className = 'ir-badge';
      const badgeIcon = document.createElement('ha-icon');
      badgeIcon.setAttribute('icon', remote.icon || 'mdi:remote');
      badge.appendChild(badgeIcon);

      const titleCol = document.createElement('div');
      titleCol.className = 'ir-title-col';

      const title = document.createElement('h3');
      title.className = 'ir-title';
      title.textContent = escapeText(remote.name || 'Untitled remote');

      const sub = document.createElement('p');
      sub.className = 'ir-sub';
      const dot = document.createElement('span');
      dot.className = 'ir-dot';
      dot.dataset.online = this._bridge ? String(Boolean(this._bridge.online)) : 'false';
      this._dotEl = dot;
      sub.appendChild(dot);

      const subText = document.createElement('span');
      subText.textContent = this._buildSubtitle() || 'No bridge assigned';
      this._subTextEl = subText;
      sub.appendChild(subText);

      if (remote.deployed === false) {
        const draft = document.createElement('span');
        draft.className = 'ir-draft-pill';
        draft.textContent = 'Draft';
        sub.appendChild(draft);
      }

      titleCol.append(title, sub);
      left.append(badge, titleCol);
      head.appendChild(left);

      if (this._mode === 'control' && this._callbacks) {
        const actions = document.createElement('div');
        actions.className = 'ir-head-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'ir-icon-btn';
        editBtn.title = 'Edit remote';
        editBtn.setAttribute('aria-label', `Edit ${remote.name}`);
        const editIc = document.createElement('ha-icon');
        editIc.setAttribute('icon', 'mdi:cog-outline');
        editBtn.appendChild(editIc);
        editBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this._callbacks?.onEdit?.(remote);
        });

        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'ir-icon-btn';
        moreBtn.title = 'More actions';
        moreBtn.setAttribute('aria-label', `More actions for ${remote.name}`);
        moreBtn.setAttribute('aria-expanded', String(this._menuOpen));
        const moreIc = document.createElement('ha-icon');
        moreIc.setAttribute('icon', 'mdi:dots-vertical');
        moreBtn.appendChild(moreIc);
        moreBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this._menuOpen = !this._menuOpen;
          this._patchLiveState();
        });
        this._moreBtnEl = moreBtn;

        actions.append(editBtn, moreBtn);

        const menu = document.createElement('div');
        menu.className = 'ir-menu';
        menu.setAttribute('role', 'menu');
        menu.hidden = !this._menuOpen;
        const items = [
          { icon: 'mdi:magic-staff', label: 'Teach in wizard', fn: () => this._callbacks?.onWizard?.(this._remote) },
          { icon: 'mdi:tune-vertical', label: 'Manual builder', fn: () => this._callbacks?.onEdit?.(this._remote) },
          { icon: 'mdi:content-copy', label: 'Copy card YAML', fn: () => this._callbacks?.onCopyYaml?.(this._remote) },
          { icon: 'mdi:content-duplicate', label: 'Duplicate remote', fn: () => this._callbacks?.onDuplicate?.(this._remote) },
          { sep: true },
          { icon: 'mdi:delete-outline', label: 'Delete remote', danger: true, fn: () => this._callbacks?.onDelete?.(this._remote) },
        ];
        for (const item of items) {
          if (item.sep) {
            const sep = document.createElement('div');
            sep.className = 'ir-menu-sep';
            menu.appendChild(sep);
            continue;
          }
          const mi = document.createElement('button');
          mi.type = 'button';
          mi.className = `ir-menu-item${item.danger ? ' danger' : ''}`;
          const ic = document.createElement('ha-icon');
          ic.setAttribute('icon', item.icon);
          const lbl = document.createElement('span');
          lbl.textContent = item.label;
          mi.append(ic, lbl);
          mi.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this._menuOpen = false;
            this._patchLiveState();
            item.fn();
          });
          menu.appendChild(mi);
        }
        this._menuEl = menu;
        actions.appendChild(menu);
        head.appendChild(actions);
      }
      outer.appendChild(head);
      if (remote.power_link && this._mode === 'control') {
        outer.appendChild(this._buildPlugPanel(remote.power_link));
      }
    }

    // Body: optional architectural device stage + tactile handset
    const visualMode = remote.visual_mode || 'svg';
    const hasCustomImg = visualMode === 'image' && Boolean(remote.custom_image);
    const showVisual = !isPlain && visualMode !== 'none';

    const body = document.createElement('div');
    body.className = 'ir-body';
    body.dataset.hasVisual = String(showVisual);

    if (showVisual) {
      const vStage = document.createElement('div');
      vStage.className = 'ir-visual-stage';
      vStage.dataset.hasImage = String(hasCustomImg);
      vStage.dataset.fit = remote.image_fit || 'contain';

      if (hasCustomImg) {
        const img = document.createElement('img');
        img.className = 'ir-custom-img';
        img.src = remote.custom_image;
        img.alt = escapeText(remote.name || 'Device image');
        vStage.appendChild(img);
      } else if (ART?.renderDeviceSvgMarkup) {
        vStage.innerHTML = ART.renderDeviceSvgMarkup(
          remote.device_type || 'custom',
          remote.name || 'Device illustration',
        );
      }
      if (remote.power_link && this._mode === 'control') {
        this._artStageEl = vStage;
        this._artReadoutEl = vStage.querySelector('.ir-heat-readout');
      }
      body.appendChild(vStage);
    }

    const stage = document.createElement('div');
    stage.className = 'ir-stage';

    const cols = remote.columns >= 3 ? 3 : 2;
    const chassis = remote.chassis || 'handset';

    const handset = document.createElement('div');
    handset.className = 'ir-handset';
    handset.dataset.cols = String(cols);
    handset.dataset.chassis = chassis;

    const emitterBar = document.createElement('div');
    emitterBar.className = 'ir-emitter-bar';
    emitterBar.innerHTML = `
      <svg class="ir-waves" viewBox="0 0 54 20" aria-hidden="true">
        <path class="ir-wave ir-wave-1" d="M18 14 A12 12 0 0 1 36 14" />
        <path class="ir-wave ir-wave-2" d="M12 11 A19 19 0 0 1 42 11" />
      </svg>
      <div class="ir-lens"><span class="ir-diode"></span></div>
    `;
    handset.appendChild(emitterBar);

    const bezel = document.createElement('div');
    bezel.className = 'ir-bezel';

    const grid = document.createElement('div');
    grid.className = 'ir-grid';
    grid.style.setProperty('--cols', String(cols));

    for (const btn of remote.buttons || []) {
      if (btn.kind === 'divider') {
        const div = document.createElement('div');
        div.className = 'ir-divider';
        div.textContent = escapeText(btn.label);
        grid.appendChild(div);
        continue;
      }

      const learned = Boolean(btn.signal);
      const isFull = (btn.span || 1) >= cols;
      const key = document.createElement('button');
      key.type = 'button';
      key.className = 'ir-key';
      key.dataset.learned = String(learned);
      key.dataset.tone = btn.tone || 'default';
      if (remote.power_link && this._mode === 'control' && isPowerButton(btn)) {
        key.dataset.powerOn = String(Boolean(remote.power_link.on));
        this._powerKeyEls.push(key);
      }
      if (isFull) key.dataset.span = 'full';
      else if (btn.span === 2) key.dataset.span = '2';

      if (this._mode === 'wizard' && this._selectedButtonId === btn.id) {
        key.dataset.selected = 'true';
      }
      if (this._sendingButtonId === btn.id) key.dataset.sending = 'true';
      if (this._sentButtonId === btn.id) key.dataset.sent = 'true';

      const tipParts = [btn.label];
      if (btn.sublabel) tipParts.push(btn.sublabel);
      if (!learned) tipParts.push('Not learned yet');
      key.title = tipParts.join(' — ');
      key.setAttribute('aria-label', tipParts.join(', '));

      const ic = document.createElement('ha-icon');
      ic.setAttribute('icon', btn.icon || 'mdi:gesture-tap-button');
      const lbl = document.createElement('span');
      lbl.className = 'ir-key-label';
      lbl.textContent = escapeText(btn.label);
      key.append(ic, lbl);

      if (this._mode === 'wizard') {
        if (learned) {
          const okDot = document.createElement('span');
          okDot.className = 'ir-learned-dot';
          okDot.title = 'Learned';
          key.appendChild(okDot);
        }
      } else if (!learned && this._mode === 'control') {
        const tag = document.createElement('span');
        tag.className = 'ir-teach-tag';
        tag.textContent = 'Teach';
        key.appendChild(tag);
      }

      // Prevent iOS/Android long-press copy/callout menu on remote keys
      key.addEventListener('contextmenu', (ev) => ev.preventDefault());

      // Smart tap-and-hold repeat for step buttons (+/-/vol/airflow/temp/brightness)
      if ((this._mode === 'control' || this._mode === 'preview') && this._isRepeatableButton(btn)) {
        let startX = 0;
        let startY = 0;
        let pointerId = null;

        key.addEventListener('pointerdown', (ev) => {
          if (ev.button !== 0) return;
          this._cancelHold();
          startX = ev.clientX;
          startY = ev.clientY;
          pointerId = ev.pointerId;
          this._holdTimer = setTimeout(() => {
            this._holdTimer = null;
            this._startHoldRepeat(btn);
          }, 400);
        });
        key.addEventListener('pointermove', (ev) => {
          if (pointerId === null || ev.pointerId !== pointerId) return;
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
            pointerId = null;
            this._cancelHold();
          }
        });
        const endHold = () => {
          pointerId = null;
          this._cancelHold();
        };
        key.addEventListener('pointerup', endHold);
        key.addEventListener('pointercancel', endHold);
        key.addEventListener('pointerleave', endHold);
      }

      key.addEventListener('click', () => {
        if (this._suppressClickBtnId === btn.id && Date.now() < this._suppressClickUntil) {
          this._suppressClickBtnId = null;
          this._suppressClickUntil = 0;
          return;
        }
        this._handleKeyPress(btn);
      });
      this._keyEls.set(btn.id, key);
      grid.appendChild(key);
    }

    bezel.appendChild(grid);
    handset.appendChild(bezel);
    stage.appendChild(handset);
    body.appendChild(stage);
    outer.appendChild(body);

    // Footer status
    if (!isPlain) {
      const foot = document.createElement('div');
      foot.className = 'ir-foot';

      const status = document.createElement('span');
      status.className = 'ir-foot-status';
      status.textContent = this._buildStatusText();
      if (this._statusText && this._statusTone) {
        status.dataset.tone = this._statusTone;
      }
      this._statusEl = status;

      foot.appendChild(status);
      if (this._bridge?.name) {
        const br = document.createElement('span');
        br.className = 'ir-foot-bridge';
        br.textContent = this._bridge.name;
        foot.appendChild(br);
      }
      outer.appendChild(foot);
    }

    root.replaceChildren(style, outer);
    this._patchPower();
  }
}

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, IrRemoteCard);
}

class IrRemoteCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = { remote_id: '' };
    this._hass = null;
    this._remotes = [];
    this._loaded = false;
  }

  setConfig(config) {
    this._config = { ...(config || {}) };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._loaded && hass?.callWS) {
      this._loaded = true;
      hass.callWS({ type: 'rf_dashboard/ir/list' })
        .then((res) => {
          this._remotes = res?.remotes || [];
          if (!this._config.remote_id && this._remotes.length > 0) {
            this._emit({ ...this._config, remote_id: this._remotes[0].id });
          }
          this._render();
        })
        .catch(() => this._render());
    }
  }

  _emit(next) {
    this._config = next;
    this.dispatchEvent(new CustomEvent('config-changed', {
      detail: { config: next },
      bubbles: true,
      composed: true,
    }));
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) return;
    const style = document.createElement('style');
    style.textContent = `
      :host { display: block; font-family: var(--primary-font-family, system-ui, sans-serif); }
      .ed { display: flex; flex-direction: column; gap: 8px; padding: 4px 0; }
      label { font-size: 13px; font-weight: 500; color: var(--secondary-text-color); }
      select {
        font: inherit; font-size: 14px; padding: 10px 12px; border-radius: 10px;
        background: var(--card-background-color, #1e232a);
        color: var(--primary-text-color, #fff);
        border: 1px solid var(--divider-color, rgba(255,255,255,0.14));
      }
      .hint { font-size: 12px; color: var(--secondary-text-color); }
    `;
    const wrap = document.createElement('div');
    wrap.className = 'ed';
    const lbl = document.createElement('label');
    lbl.textContent = 'Virtual IR remote';
    const sel = document.createElement('select');
    if (!this._remotes.length) {
      const opt = document.createElement('option');
      opt.value = this._config.remote_id || '';
      opt.textContent = this._config.remote_id || 'Loading remotes…';
      sel.appendChild(opt);
    } else {
      for (const rem of this._remotes) {
        const opt = document.createElement('option');
        opt.value = rem.id;
        opt.textContent = rem.area ? `${rem.name} (${rem.area})` : rem.name;
        if (rem.id === this._config.remote_id) opt.selected = true;
        sel.appendChild(opt);
      }
    }
    sel.addEventListener('change', (ev) => {
      this._emit({ ...this._config, remote_id: ev.target.value });
    });
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = 'Place any RF Dashboard virtual remote on any Home Assistant dashboard.';
    wrap.append(lbl, sel, hint);
    root.replaceChildren(style, wrap);
  }
}

if (!customElements.get('ir-remote-card-editor')) {
  customElements.define('ir-remote-card-editor', IrRemoteCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: 'IR Virtual Remote',
    description: 'Tactile virtual IR remote card created in RF Dashboard.',
  });
}

loadArt().catch(() => {});
