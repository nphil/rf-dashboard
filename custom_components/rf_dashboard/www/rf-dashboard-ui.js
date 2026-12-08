// Shared visual system for the RF dashboard's two views (custom:rf-dashboard-card and
// custom:ble-dashboard-card). One file so both views can never drift apart: tokens, the verdict,
// modules, wells, status chips and lamps, buttons, segmented tabs, the switch and dialogs.
//
// Every colour, radius and shadow resolves from Home Assistant theme variables with a fallback, so
// the console follows whichever of the user's themes is active (light or dark). On soft/neumorphic
// themes that define --soft-shadow-* the modules read as raised, wells as recessed and keys as
// pressable; on flat themes the same roles fall back to hairlines.
//
// Loaded by each card with the card module's own cache-busting query string (see loadUi() in the
// cards), so this file always ships in lockstep with them.

export const LEVEL_ICON = {
  ok: 'mdi:check-circle',
  watch: 'mdi:alert-circle',
  down: 'mdi:close-circle',
  unknown: 'mdi:help-circle',
};

export const UI_CSS = `
:host {
  --c-surface: var(--ha-card-background, var(--card-background-color, #ffffff));
  /* Recess: the theme's own if it has one (soft themes), else a shade of the card surface pulled
     toward the text colour, which darkens on light themes and lightens on dark ones.
     --ha-color-surface-lower is avoided: several themes leave it at a light-mode value in dark mode. */
  --c-recess: var(--soft-recess, color-mix(in srgb, var(--ha-card-background, var(--card-background-color, #ffffff)) 92%, var(--primary-text-color, #1f2933)));
  --c-ink: var(--primary-text-color, #1f2933);
  --c-muted: var(--secondary-text-color, #5f6b7a);
  --c-line: var(--divider-color, rgba(0, 0, 0, 0.12));
  --c-accent: var(--primary-color, #03a9f4);
  --c-on-accent: var(--text-primary-color, #ffffff);
  --c-ok: var(--success-color, #2e7d32);
  --c-watch: var(--warning-color, #b26a00);
  --c-down: var(--error-color, #c62828);
  --c-idle: var(--secondary-text-color, #5f6b7a);
  --c-tx: var(--warning-color, #b26a00);
  /* A panel view zeroes --ha-card-* for its single card and hands the theme's real values over as
     --restore-card-*; the console draws its own modules, so it takes those first. */
  --r-module: var(--restore-card-border-radius, var(--ha-card-border-radius, 16px));
  --r-well: var(--soft-control-radius, 12px);
  --r-key: 12px;
  --e-module: var(--restore-card-box-shadow, var(--ha-card-box-shadow, none));
  --b-module: var(--restore-card-border-width, var(--ha-card-border-width, 1px)) solid var(--ha-card-border-color, var(--c-line));
  --e-key: var(--soft-shadow-small, 0 0 0 1px var(--c-line));
  --e-well: var(--soft-shadow-inset, inset 0 0 0 1px var(--c-line));
  --e-well-thin: inset 1px 1px 2px var(--soft-shadow-dark, rgba(0, 0, 0, 0.1)), inset -1px -1px 2px var(--soft-shadow-light, rgba(255, 255, 255, 0));
  --gap: 20px;
  --pad: 22px;
  display: block;
  container-type: inline-size;
  font-family: var(--ha-font-family-body, Roboto, "Noto Sans", system-ui, sans-serif);
  color: var(--c-ink);
  -webkit-font-smoothing: antialiased;
}
*, *::before, *::after { box-sizing: border-box; }
h1, h2, h3, h4, p, ul, ol, dl, dd, figure { margin: 0; }
ul, ol { padding: 0; list-style: none; }
a { color: inherit; }
button { font-family: inherit; }
[hidden] { display: none !important; }
:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 2px; }
ha-icon { display: inline-flex; flex: none; }

.ui-num { font-variant-numeric: tabular-nums; }
.ui-sub { font-size: 13px; line-height: 18px; color: var(--c-muted); }
.ui-meta { font-size: 12px; line-height: 16px; color: var(--c-muted); }
.ui-sr {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;
}

/* The console column. */
.ui-shell {
  max-width: 1320px; margin: 0 auto; padding: 20px 24px 40px;
  display: flex; flex-direction: column; gap: var(--gap);
}

/* Modules: the raised panels everything else sits in. Few of them, never nested. */
.ui-module {
  background: var(--c-surface); border-radius: var(--r-module); box-shadow: var(--e-module);
  border: var(--b-module); padding: var(--pad); display: flex; flex-direction: column; gap: 16px;
  min-width: 0;
}
.ui-module-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px 16px;
  flex-wrap: wrap; min-height: 32px;
}
.ui-module-title {
  font-size: 16px; line-height: 22px; font-weight: 600; letter-spacing: -0.005em;
  display: flex; align-items: center; gap: 10px; min-width: 0;
}
.ui-module-title ha-icon { --mdc-icon-size: 20px; color: var(--c-muted); }
.ui-module-title .ui-sub { font-weight: 400; }

/* Wells: recessed displays where live data is drawn. */
.ui-well { background: var(--c-recess); border-radius: var(--r-well); box-shadow: var(--e-well); }

/* The verdict: the view's one answer, and the only loud thing on it. */
.ui-verdict {
  --lvl: var(--c-ok);
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px 18px;
  padding: 18px var(--pad); border-radius: var(--r-module); background: var(--c-surface);
  box-shadow: var(--e-module); border: var(--b-module);
}
.ui-verdict[data-level="watch"] { --lvl: var(--c-watch); background: color-mix(in srgb, var(--c-watch) 9%, var(--c-surface)); }
.ui-verdict[data-level="down"] { --lvl: var(--c-down); background: color-mix(in srgb, var(--c-down) 9%, var(--c-surface)); }
.ui-verdict[data-level="unknown"] { --lvl: var(--c-idle); }
.ui-verdict-glyph {
  position: relative; width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center;
  background: var(--c-surface); box-shadow: var(--e-key); color: var(--lvl);
}
.ui-verdict-glyph > ha-icon { --mdc-icon-size: 26px; }
.ui-verdict-glyph::after {
  content: ''; position: absolute; inset: 3px; border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--lvl) 75%, transparent);
}
.ui-verdict-glyph::before {
  content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--lvl); opacity: 0;
}
.ui-verdict.is-new .ui-verdict-glyph::before { animation: ui-ping 1.4s cubic-bezier(0.2, 0.6, 0.3, 1) 2; }
.ui-verdict[data-level="down"] .ui-verdict-glyph::before { animation: ui-ping 2.6s cubic-bezier(0.2, 0.6, 0.3, 1) infinite; }
.ui-verdict-badge {
  position: absolute; right: -4px; bottom: -4px; width: 22px; height: 22px; border-radius: 50%;
  display: grid; place-items: center; background: var(--c-surface); color: var(--lvl);
}
.ui-verdict-badge ha-icon { --mdc-icon-size: 20px; }
.ui-verdict-title { font-size: 22px; line-height: 28px; font-weight: 600; letter-spacing: -0.01em; text-wrap: balance; }
.ui-verdict-body { font-size: 14px; line-height: 20px; color: var(--c-muted); margin-top: 2px; text-wrap: pretty; }
.ui-verdict-aside { justify-self: end; display: flex; align-items: center; gap: 8px; }
@keyframes ui-ping {
  from { transform: scale(1); opacity: 0.6; }
  to { transform: scale(1.9); opacity: 0; }
}

/* Status: lamp (colour + shape) and chip (icon + word). Never colour alone. */
.ui-lamp {
  --lvl: var(--c-idle);
  width: 10px; height: 10px; border-radius: 50%; background: var(--lvl); flex: none;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--lvl) 20%, transparent);
}
.ui-lamp[data-level="ok"] { --lvl: var(--c-ok); }
.ui-lamp[data-level="watch"] { --lvl: var(--c-watch); animation: ui-breathe 2.4s ease-out infinite; }
.ui-lamp[data-level="down"] { --lvl: var(--c-down); animation: ui-breathe 2.4s ease-out infinite; }
@keyframes ui-breathe {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--lvl) 55%, transparent); }
  70%, 100% { box-shadow: 0 0 0 9px color-mix(in srgb, var(--lvl) 0%, transparent); }
}
.ui-chip {
  --lvl: var(--c-idle);
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px 2px 5px; border-radius: 999px;
  font-size: 12.5px; line-height: 18px; font-weight: 500; white-space: nowrap;
  color: var(--lvl); background: color-mix(in srgb, var(--lvl) 13%, transparent);
}
.ui-chip ha-icon { --mdc-icon-size: 15px; }
.ui-chip[data-level="ok"] { --lvl: var(--c-ok); }
.ui-chip[data-level="watch"] { --lvl: var(--c-watch); }
.ui-chip[data-level="down"] { --lvl: var(--c-down); }

/* Keys: pressable controls. Raised at rest, pressed into the surface while active. */
.ui-btn {
  appearance: none; border: 0; font: inherit; font-size: 14px; font-weight: 500; line-height: 20px;
  color: var(--c-ink); background: var(--c-surface); border-radius: var(--r-key); box-shadow: var(--e-key);
  min-height: 38px; padding: 8px 16px; display: inline-flex; align-items: center; justify-content: center;
  gap: 8px; cursor: pointer; white-space: nowrap; text-decoration: none;
}
.ui-btn ha-icon { --mdc-icon-size: 18px; }
.ui-btn:hover { background: color-mix(in srgb, var(--c-accent) 7%, var(--c-surface)); }
.ui-btn:active { box-shadow: var(--e-well); transform: translateY(1px); }
.ui-btn:disabled { opacity: 0.5; cursor: not-allowed; box-shadow: none; transform: none; }
.ui-btn-primary { background: var(--c-accent); color: var(--c-on-accent); }
.ui-btn-primary:hover { background: color-mix(in srgb, var(--c-ink) 10%, var(--c-accent)); }
.ui-btn-danger { background: var(--c-down); color: #ffffff; }
.ui-btn-danger:hover { background: color-mix(in srgb, #000000 12%, var(--c-down)); }
.ui-btn-transmit { background: var(--c-tx); color: #ffffff; }
.ui-btn-transmit:hover { background: color-mix(in srgb, #000000 12%, var(--c-tx)); }
.ui-btn-quiet { background: transparent; box-shadow: none; color: var(--c-accent); padding: 8px 10px; }
.ui-btn-quiet:hover { background: color-mix(in srgb, var(--c-accent) 9%, transparent); }
.ui-btn-quiet:active { box-shadow: none; }
.ui-btn.is-busy { cursor: progress; }

/* Segmented tabs: a recessed track with the chosen segment raised out of it. */
.ui-seg {
  display: inline-flex; padding: 4px; gap: 2px; border-radius: 999px; background: var(--c-recess);
  box-shadow: var(--e-well); max-width: 100%; overflow-x: auto; scrollbar-width: none;
}
.ui-seg > button {
  appearance: none; border: 0; background: transparent; font: inherit; font-size: 13.5px; font-weight: 500;
  color: var(--c-muted); padding: 6px 16px; min-height: 34px; border-radius: 999px; cursor: pointer;
  white-space: nowrap;
}
.ui-seg > button:hover { color: var(--c-ink); }
.ui-seg > button[aria-selected="true"] { background: var(--c-surface); color: var(--c-ink); box-shadow: var(--e-key); }

/* Switch: a checkbox with role="switch". */
.ui-switch {
  appearance: none; margin: 0; width: 46px; height: 28px; border-radius: 999px; flex: none;
  background: var(--c-recess); box-shadow: var(--e-well); position: relative; cursor: pointer;
}
.ui-switch::after {
  content: ''; position: absolute; top: 4px; left: 4px; width: 20px; height: 20px; border-radius: 50%;
  background: var(--c-surface); box-shadow: var(--e-key);
}
.ui-switch:checked { background: var(--c-accent); }
.ui-switch:checked::after { transform: translateX(18px); }
.ui-switch:disabled { opacity: 0.5; cursor: not-allowed; }

/* Dialogs: native <dialog> for focus containment and Escape; restyled to the theme. */
dialog.ui-dialog {
  border: 0; padding: 0; color: var(--c-ink); border-radius: var(--r-module);
  background: var(--ha-dialog-surface-background, var(--c-surface));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28); width: min(480px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
}
dialog.ui-dialog::backdrop { background: rgba(10, 16, 24, 0.42); }
.ui-dialog-body { padding: 24px 24px 8px; display: flex; flex-direction: column; gap: 10px; }
.ui-dialog-title { font-size: 19px; line-height: 26px; font-weight: 600; letter-spacing: -0.005em; }
.ui-dialog-text { font-size: 14px; line-height: 21px; color: var(--c-muted); }
.ui-dialog-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 18px 24px 24px; flex-wrap: wrap; }

.ui-empty { font-size: 13.5px; line-height: 20px; color: var(--c-muted); }

@container (max-width: 600px) {
  :host { --gap: 14px; --pad: 16px; }
  .ui-shell { padding: 12px 12px 32px; }
  .ui-verdict { grid-template-columns: auto minmax(0, 1fr); padding: 16px; gap: 10px 14px; }
  .ui-verdict-aside { grid-column: 1 / -1; justify-self: start; }
  .ui-verdict-glyph { width: 44px; height: 44px; }
  .ui-verdict-glyph > ha-icon { --mdc-icon-size: 22px; }
  .ui-verdict-title { font-size: 19px; line-height: 25px; }
}
@media (prefers-reduced-motion: no-preference) {
  .ui-btn, .ui-seg > button, .ui-switch, .ui-switch::after {
    transition: background-color 160ms ease, box-shadow 160ms ease, transform 160ms ease, color 160ms ease;
  }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; }
}
`;

// --- DOM ------------------------------------------------------------------------------------------

// Builds an element. Text only ever reaches the DOM through textContent / Text nodes, never HTML.
// props: class, text, attrs, on, style, dataset, hidden, plus any plain property (e.g. href, type).
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'attrs') for (const [a, v] of Object.entries(value)) { if (v !== undefined && v !== null && v !== false) node.setAttribute(a, v === true ? '' : String(v)); }
    else if (key === 'on') for (const [ev, fn] of Object.entries(value)) node.addEventListener(ev, fn);
    else if (key === 'style') for (const [p, v] of Object.entries(value)) node.style.setProperty(p, String(v));
    else if (key === 'dataset') for (const [d, v] of Object.entries(value)) node.dataset[d] = String(v);
    else node[key] = value;
  }
  append(node, children);
  return node;
}

export function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

export function icon(name, className) {
  const node = document.createElement('ha-icon');
  node.setAttribute('icon', name);
  if (className) node.className = className;
  return node;
}

export function lamp(level) {
  return h('span', { class: 'ui-lamp', dataset: { level: LEVEL_ICON[level] ? level : 'unknown' }, attrs: { 'aria-hidden': 'true' } });
}

export function chip(level, word) {
  const safe = LEVEL_ICON[level] ? level : 'unknown';
  return h('span', { class: 'ui-chip', dataset: { level: safe } }, icon(LEVEL_ICON[safe]), h('span', { text: word }));
}

// The verdict block. set() only touches the DOM when the verdict actually changes, and plays one
// ping on the glyph when it does (not on first paint).
export function createVerdict(glyphIcon) {
  const glyphIconEl = icon(glyphIcon);
  const badgeIcon = icon(LEVEL_ICON.unknown);
  const title = h('h2', { class: 'ui-verdict-title' });
  const body = h('p', { class: 'ui-verdict-body' });
  const aside = h('div', { class: 'ui-verdict-aside' });
  const el = h('section', { class: 'ui-verdict', dataset: { level: 'unknown' }, attrs: { 'aria-live': 'polite' } },
    h('div', { class: 'ui-verdict-glyph', attrs: { 'aria-hidden': 'true' } }, glyphIconEl, h('span', { class: 'ui-verdict-badge' }, badgeIcon)),
    h('div', {}, title, body),
    aside,
  );
  let signature = null;
  return {
    el,
    aside,
    set({ level, title: titleText, body: bodyText }) {
      const safe = LEVEL_ICON[level] ? level : 'unknown';
      const next = `${safe}|${titleText}|${bodyText}`;
      if (next === signature) return;
      const levelChanged = signature !== null && !signature.startsWith(`${safe}|`);
      signature = next;
      el.dataset.level = safe;
      badgeIcon.setAttribute('icon', LEVEL_ICON[safe]);
      title.textContent = titleText;
      body.textContent = bodyText || '';
      body.hidden = !bodyText;
      if (levelChanged) {
        el.classList.remove('is-new');
        void el.offsetWidth; // restart the ping animation
        el.classList.add('is-new');
      }
    },
  };
}

// Segmented tabs. onSelect(id) fires on click and on arrow-key navigation.
export function createSegmented(label, options, selected, onSelect) {
  const buttons = new Map();
  const el = h('div', { class: 'ui-seg', attrs: { role: 'tablist', 'aria-label': label } });
  const select = (id, focus) => {
    for (const [key, btn] of buttons) {
      const on = key === id;
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      if (on && focus) btn.focus();
    }
  };
  options.forEach(([id, text], index) => {
    const btn = h('button', {
      type: 'button', text,
      attrs: { role: 'tab', 'aria-selected': id === selected ? 'true' : 'false', tabindex: id === selected ? '0' : '-1' },
      on: {
        click: () => { select(id, false); onSelect(id); },
        keydown: (event) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const next = options[(index + step + options.length) % options.length][0];
          select(next, true);
          onSelect(next);
        },
      },
    });
    buttons.set(id, btn);
    el.append(btn);
  });
  return { el, select: (id) => select(id, false) };
}

// --- Home Assistant integration -------------------------------------------------------------------

export function fire(node, type, detail = {}) {
  node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}

// In-app navigation, same as HA's own links: no page reload.
export function navigate(path) {
  window.history.pushState(null, '', path);
  window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
}

// Makes an <a href> navigate in-app on a plain click while keeping middle/modifier clicks native.
export function inAppLink(anchor) {
  anchor.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(anchor.getAttribute('href'));
  });
  return anchor;
}

export function toast(node, message) {
  fire(node, 'hass-notification', { message });
}

// One reusable confirmation dialog per shadow root. Resolves true only on the confirm button.
// Disruptive actions start with focus on Cancel, so Enter never confirms by accident.
export function confirmAction(root, { title, text, confirm, tone = 'primary' }) {
  let dialog = root.querySelector('dialog.ui-dialog[data-role="confirm"]');
  if (!dialog) {
    dialog = h('dialog', { class: 'ui-dialog', dataset: { role: 'confirm' } });
    root.append(dialog);
  }
  const previous = root.activeElement || document.activeElement;
  return new Promise((resolve) => {
    let result = false;
    const cancelBtn = h('button', { class: 'ui-btn', type: 'button', text: 'Cancel', on: { click: () => dialog.close() } });
    const confirmBtn = h('button', {
      class: `ui-btn ${tone === 'danger' ? 'ui-btn-danger' : 'ui-btn-primary'}`, type: 'button', text: confirm,
      on: { click: () => { result = true; dialog.close(); } },
    });
    clear(dialog);
    const titleId = `ui-dialog-title-${Math.random().toString(36).slice(2, 8)}`;
    dialog.setAttribute('aria-labelledby', titleId);
    append(dialog, [
      h('div', { class: 'ui-dialog-body' },
        h('h2', { class: 'ui-dialog-title', id: titleId, text: title }),
        (Array.isArray(text) ? text : [text]).filter(Boolean).map((line) => (line instanceof Node ? line : h('p', { class: 'ui-dialog-text', text: line })))),
      h('div', { class: 'ui-dialog-foot' }, cancelBtn, confirmBtn),
    ]);
    dialog.addEventListener('close', () => {
      if (previous && typeof previous.focus === 'function') previous.focus();
      resolve(result);
    }, { once: true });
    dialog.showModal();
    (tone === 'danger' ? cancelBtn : confirmBtn).focus();
  });
}

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// --- Formatting -------------------------------------------------------------------------------------

// Clock formatter that honours the user's HA profile (language, 12/24 h, local or server zone).
export function timeFormatter(hass, { date = false, seconds = false } = {}) {
  const locale = hass?.locale || {};
  const hour12 = locale.time_format === '12' ? true : locale.time_format === '24' ? false : undefined;
  const timeZone = locale.time_zone === 'server' ? hass?.config?.time_zone : undefined;
  const options = { hour: 'numeric', minute: '2-digit', hour12, timeZone };
  if (seconds) options.second = '2-digit';
  if (date) Object.assign(options, { month: 'short', day: 'numeric' });
  try {
    return new Intl.DateTimeFormat(locale.language || navigator.language, options);
  } catch (err) {
    return new Intl.DateTimeFormat(undefined, options);
  }
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60);
  const rest = m % 60;
  if (hrs < 24) return rest ? `${hrs} h ${rest} min` : `${hrs} h`;
  const days = Math.floor(hrs / 24);
  return `${days} d ${hrs % 24} h`;
}

export function listNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function capitalize(text) {
  const s = String(text || '');
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
