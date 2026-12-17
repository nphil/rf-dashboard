// Architectural device SVG illustrations, device-type metadata, suggested button maps,
// and smart client-side canvas image resizing/optimization for RF Dashboard IR remotes.

export const DEVICE_TYPE_FALLBACK = [
  { id: 'oil_heater', name: 'Oil / Space Heater', group: 'Climate & air', icon: 'mdi:radiator', accent: '#E87B35', default_columns: 2, default_chassis: 'handset', hint: 'Radiator or convection heater' },
  { id: 'ac', name: 'Air Conditioner / Mini-Split', group: 'Climate & air', icon: 'mdi:air-conditioner', accent: '#38BDF8', default_columns: 2, default_chassis: 'handset', hint: 'Wall split, window, or portable AC' },
  { id: 'tower_fan', name: 'Tower / Standing Fan', group: 'Climate & air', icon: 'mdi:fan', accent: '#22D3EE', default_columns: 2, default_chassis: 'handset', hint: 'Oscillating tower or pedestal fan' },
  { id: 'ceiling_fan', name: 'Ceiling Fan', group: 'Climate & air', icon: 'mdi:ceiling-fan', accent: '#38BDF8', default_columns: 2, default_chassis: 'compact', hint: 'Overhead fan and light kit' },
  { id: 'air_purifier', name: 'Air Purifier', group: 'Climate & air', icon: 'mdi:air-purifier', accent: '#5DA271', default_columns: 2, default_chassis: 'handset', hint: 'HEPA room purifier' },
  { id: 'bladeless_purifier', name: 'Bladeless Purifier / Hot+Cool', group: 'Climate & air', icon: 'mdi:air-filter', accent: '#38BDF8', default_columns: 2, default_chassis: 'curved', hint: 'Dyson Pure Hot+Cool or bladeless fan' },
  { id: 'humidifier', name: 'Humidifier / Dehumidifier', group: 'Climate & air', icon: 'mdi:air-humidifier', accent: '#38BDF8', default_columns: 2, default_chassis: 'compact', hint: 'Mist humidifier or dehumidifier' },
  { id: 'fireplace', name: 'Electric Fireplace', group: 'Climate & air', icon: 'mdi:fireplace', accent: '#F59E0B', default_columns: 2, default_chassis: 'compact', hint: 'Flame brightness and heat control' },
  { id: 'tv', name: 'Television', group: 'Entertainment', icon: 'mdi:television', accent: '#3FA7A0', default_columns: 3, default_chassis: 'handset', hint: 'Power, input, volume, and channels' },
  { id: 'projector', name: 'Projector', group: 'Entertainment', icon: 'mdi:projector', accent: '#6366F1', default_columns: 3, default_chassis: 'compact', hint: 'Home theater or ceiling projector' },
  { id: 'soundbar', name: 'Soundbar', group: 'Entertainment', icon: 'mdi:soundbar', accent: '#8B7CF6', default_columns: 3, default_chassis: 'compact', hint: 'Audio bar, volume, source, and EQ' },
  { id: 'avr', name: 'AV Receiver / Amplifier', group: 'Entertainment', icon: 'mdi:audio-video', accent: '#8B7CF6', default_columns: 3, default_chassis: 'grid', hint: 'Multi-input stereo or surround amp' },
  { id: 'media_box', name: 'Streaming / Media Box', group: 'Entertainment', icon: 'mdi:set-top-box', accent: '#3FA7A0', default_columns: 3, default_chassis: 'handset', hint: 'Cable box, Blu-ray, or media player' },
  { id: 'led_strip', name: 'LED Strip / Light Bar', group: 'Lighting', icon: 'mdi:led-strip-variant', accent: '#F2B84B', default_columns: 2, default_chassis: 'compact', hint: 'Color, brightness, and scene bar' },
  { id: 'lamp', name: 'Floor / Desk Lamp', group: 'Lighting', icon: 'mdi:floor-lamp', accent: '#F2B84B', default_columns: 2, default_chassis: 'compact', hint: 'Dimming and color temperature lamp' },
  { id: 'candles', name: 'Accent Lights / Candles', group: 'Lighting', icon: 'mdi:candle', accent: '#F59E0B', default_columns: 2, default_chassis: 'compact', hint: 'Flameless candles and timer lights' },
  { id: 'blinds', name: 'Motorized Blinds / Shades', group: 'Home & utility', icon: 'mdi:blinds', accent: '#5DA271', default_columns: 3, default_chassis: 'compact', hint: 'Open, stop, close, and presets' },
  { id: 'vacuum', name: 'Robot Vacuum', group: 'Home & utility', icon: 'mdi:robot-vacuum', accent: '#3FA7A0', default_columns: 3, default_chassis: 'compact', hint: 'Clean, spot, dock, and suction' },
  { id: 'custom', name: 'Custom / Other Device', group: 'Home & utility', icon: 'mdi:remote', accent: '#7C8A99', default_columns: 2, default_chassis: 'handset', hint: 'Start with a clean custom layout' },
];

export const SUGGESTED_BUTTONS = {
  oil_heater: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'level_up', label: 'Increase', sublabel: 'Level / Temp +', icon: 'mdi:plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mode', label: 'Mode', sublabel: 'Heat / ECO', icon: 'mdi:heat-wave', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'level_down', label: 'Decrease', sublabel: 'Level / Temp -', icon: 'mdi:minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: 'Auto off', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'display', label: 'Display', sublabel: 'Lights on/off', icon: 'mdi:lightbulb-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mute', label: 'Mute', sublabel: 'Sound on/off', icon: 'mdi:volume-off', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  ac: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'temp_up', label: 'Temp +', sublabel: 'Warmer', icon: 'mdi:thermometer-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mode', label: 'Mode', sublabel: 'Cool / Heat / Dry', icon: 'mdi:snowflake', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'temp_down', label: 'Temp -', sublabel: 'Cooler', icon: 'mdi:thermometer-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'fan', label: 'Fan', sublabel: 'Speed', icon: 'mdi:fan', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'swing', label: 'Swing', sublabel: 'Louver', icon: 'mdi:arrow-up-down', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: 'Schedule', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  tower_fan: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'speed_up', label: 'Speed +', sublabel: 'Faster', icon: 'mdi:fan-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'oscillate', label: 'Oscillate', sublabel: 'Sweep', icon: 'mdi:arrow-left-right', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'speed_down', label: 'Speed -', sublabel: 'Slower', icon: 'mdi:fan-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mode', label: 'Mode', sublabel: 'Breeze / Sleep', icon: 'mdi:weather-windy', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: 'Auto off', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mute', label: 'Mute', sublabel: 'Beeps', icon: 'mdi:volume-off', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  ceiling_fan: [
    { id: 'fan_off', label: 'Fan Off', sublabel: '', icon: 'mdi:fan-off', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'light', label: 'Light', sublabel: 'On / Off', icon: 'mdi:lightbulb-outline', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'speed_low', label: 'Low', sublabel: '', icon: 'mdi:fan-speed-1', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'speed_med', label: 'Medium', sublabel: '', icon: 'mdi:fan-speed-2', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'speed_high', label: 'High', sublabel: '', icon: 'mdi:fan-speed-3', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'reverse', label: 'Reverse', sublabel: 'Direction', icon: 'mdi:cached', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  air_purifier: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'speed', label: 'Fan Speed', sublabel: '', icon: 'mdi:fan', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'auto', label: 'Auto', sublabel: 'Sensor mode', icon: 'mdi:air-purifier', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'sleep', label: 'Sleep', sublabel: 'Quiet', icon: 'mdi:sleep', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: '', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  bladeless_purifier: [
    { id: 'power', label: 'Power', sublabel: 'Standby On / Off', icon: 'mdi:power', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: 'Sleep off', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'heat_up', label: 'Heat +', sublabel: 'Warmer target', icon: 'mdi:thermometer-plus', span: 1, tone: 'warm', kind: 'button', repeats: 1 },
    { id: 'fan_up', label: 'Airflow +', sublabel: 'Speed 1–10', icon: 'mdi:fan-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'heat_down', label: 'Heat −', sublabel: 'Cooler target', icon: 'mdi:thermometer-minus', span: 1, tone: 'warm', kind: 'button', repeats: 1 },
    { id: 'fan_down', label: 'Airflow −', sublabel: 'Speed 1–10', icon: 'mdi:fan-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'cool_mode', label: 'Cool', sublabel: 'Fan mode', icon: 'mdi:snowflake', span: 1, tone: 'cool', kind: 'button', repeats: 1 },
    { id: 'rotate', label: 'Oscillate', sublabel: 'Sweep on / off', icon: 'mdi:arrow-left-right', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'direct', label: 'Jet Focus', sublabel: 'Personal beam', icon: 'mdi:target-variant', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'spread', label: 'Diffused', sublabel: 'Wide room air', icon: 'mdi:weather-windy', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  humidifier: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'mist_up', label: 'Mist +', sublabel: '', icon: 'mdi:plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mode', label: 'Mode', sublabel: 'Auto / Warm', icon: 'mdi:water-percent', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mist_down', label: 'Mist -', sublabel: '', icon: 'mdi:minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: '', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  fireplace: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'flame', label: 'Flame', sublabel: 'Brightness', icon: 'mdi:fire', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'heat', label: 'Heat', sublabel: 'Low / High', icon: 'mdi:heat-wave', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'temp_up', label: 'Temp +', sublabel: '', icon: 'mdi:thermometer-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'temp_down', label: 'Temp -', sublabel: '', icon: 'mdi:thermometer-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: '', icon: 'mdi:clock-outline', span: 2, tone: 'default', kind: 'button', repeats: 1 },
  ],
  tv: [
    { id: 'power', label: 'Power', sublabel: '', icon: 'mdi:power', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'input', label: 'Input', sublabel: '', icon: 'mdi:import', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mute', label: 'Mute', sublabel: '', icon: 'mdi:volume-off', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_up', label: 'Vol +', sublabel: '', icon: 'mdi:volume-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'home', label: 'Home', sublabel: '', icon: 'mdi:home-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'ch_up', label: 'Ch +', sublabel: '', icon: 'mdi:chevron-up', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_down', label: 'Vol -', sublabel: '', icon: 'mdi:volume-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'back', label: 'Back', sublabel: '', icon: 'mdi:arrow-left', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'ch_down', label: 'Ch -', sublabel: '', icon: 'mdi:chevron-down', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  projector: [
    { id: 'power', label: 'Power', sublabel: '', icon: 'mdi:power', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'source', label: 'Source', sublabel: '', icon: 'mdi:import', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'blank', label: 'Blank', sublabel: '', icon: 'mdi:eye-off-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_up', label: 'Vol +', sublabel: '', icon: 'mdi:volume-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'menu', label: 'Menu', sublabel: '', icon: 'mdi:menu', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_down', label: 'Vol -', sublabel: '', icon: 'mdi:volume-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  soundbar: [
    { id: 'power', label: 'Power', sublabel: '', icon: 'mdi:power', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'source', label: 'Source', sublabel: '', icon: 'mdi:audio-input-stereo-minijack', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mute', label: 'Mute', sublabel: '', icon: 'mdi:volume-off', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_up', label: 'Vol +', sublabel: '', icon: 'mdi:volume-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'eq', label: 'EQ', sublabel: '', icon: 'mdi:equalizer', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_down', label: 'Vol -', sublabel: '', icon: 'mdi:volume-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  avr: [
    { id: 'power', label: 'Power', sublabel: '', icon: 'mdi:power', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'mute', label: 'Mute', sublabel: '', icon: 'mdi:volume-off', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mode', label: 'Surround', sublabel: '', icon: 'mdi:surround-sound', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_up', label: 'Vol +', sublabel: '', icon: 'mdi:volume-plus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'hdmi1', label: 'HDMI 1', sublabel: '', icon: 'mdi:video-input-hdmi', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'vol_down', label: 'Vol -', sublabel: '', icon: 'mdi:volume-minus', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  media_box: [
    { id: 'power', label: 'Power', sublabel: '', icon: 'mdi:power', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'home', label: 'Home', sublabel: '', icon: 'mdi:home-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'play_pause', label: 'Play / Pause', sublabel: '', icon: 'mdi:play-pause', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'back', label: 'Back', sublabel: '', icon: 'mdi:arrow-left', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'ok', label: 'Select', sublabel: '', icon: 'mdi:check-circle-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'menu', label: 'Menu', sublabel: '', icon: 'mdi:menu', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  led_strip: [
    { id: 'on', label: 'On', sublabel: '', icon: 'mdi:lightbulb-on-outline', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'off', label: 'Off', sublabel: '', icon: 'mdi:lightbulb-off-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'bright_up', label: 'Brighter', sublabel: '', icon: 'mdi:brightness-7', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'bright_down', label: 'Dimmer', sublabel: '', icon: 'mdi:brightness-5', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'mode', label: 'Scene', sublabel: '', icon: 'mdi:palette-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer', label: 'Timer', sublabel: '', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  lamp: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'bright_up', label: 'Brighter', sublabel: '', icon: 'mdi:brightness-7', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'warmth', label: 'Warm / Cool', sublabel: '', icon: 'mdi:theme-light-dark', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'bright_down', label: 'Dimmer', sublabel: '', icon: 'mdi:brightness-5', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'night', label: 'Night', sublabel: '', icon: 'mdi:weather-night', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  candles: [
    { id: 'on', label: 'On', sublabel: '', icon: 'mdi:candle', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'off', label: 'Off', sublabel: '', icon: 'mdi:power', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer_4h', label: '4 Hours', sublabel: '', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'timer_6h', label: '6 Hours', sublabel: '', icon: 'mdi:clock-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'flicker', label: 'Flicker', sublabel: '', icon: 'mdi:fire', span: 2, tone: 'default', kind: 'button', repeats: 1 },
  ],
  blinds: [
    { id: 'open', label: 'Open', sublabel: '', icon: 'mdi:blinds-open', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'stop', label: 'Stop', sublabel: '', icon: 'mdi:stop', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'close', label: 'Close', sublabel: '', icon: 'mdi:blinds', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  vacuum: [
    { id: 'clean', label: 'Clean', sublabel: '', icon: 'mdi:robot-vacuum', span: 1, tone: 'accent', kind: 'button', repeats: 1 },
    { id: 'pause', label: 'Pause', sublabel: '', icon: 'mdi:pause', span: 1, tone: 'default', kind: 'button', repeats: 1 },
    { id: 'dock', label: 'Dock', sublabel: '', icon: 'mdi:home-lightning-bolt-outline', span: 1, tone: 'default', kind: 'button', repeats: 1 },
  ],
  custom: [
    { id: 'power', label: 'Power', sublabel: 'On / Off', icon: 'mdi:power', span: 2, tone: 'accent', kind: 'button', repeats: 1 },
  ],
};

// Crisp geometric architectural elevations (OpenGarden-inspired industrial design).
// All shapes are deterministic vector geometry on a 240x132 stage with reactive `.ir-art-glow`
// elements that softly illuminate in `--ir-accent` when transmitting.
const SVG_SHAPES = {
  // Dreo OH521 oil-filled radiator in three-quarter view: black glass control panel with
  // LED readout, heat-level dashes and the vertical ambient bar; perforated side rail;
  // eight M-fins receding to the rear handle; two caster crossbars. Live-state hooks for
  // a linked smart plug: `.ir-heat-readout` (text), `.ir-heat-seg-1..3` (level dashes),
  // `.ir-heat-ambient`, `.ir-heat-waves`, `.ir-heat-aura` (styled by the card's
  // `.ir-visual-stage[data-heat]`).
  oil_heater: () => {
    const fins = Array.from({ length: 8 }, (_, i) => {
      const x = (99 + i * 9.5).toFixed(1);
      const top = (13 + i * 0.85).toFixed(2);
      const h = (95 - i * 1.5).toFixed(2);
      const op = (0.27 - i * 0.014).toFixed(3);
      return `<rect x="${x}" y="${top}" width="7.6" height="${h}" rx="3.8" fill="currentColor" fill-opacity="${op}" stroke="currentColor" stroke-opacity="0.2" stroke-width="0.8"/>`
        + `<line x1="${(Number(x) + 1.7).toFixed(1)}" y1="${(Number(top) + 5).toFixed(1)}" x2="${(Number(x) + 1.7).toFixed(1)}" y2="${(Number(top) + Number(h) - 5).toFixed(1)}" stroke="currentColor" stroke-opacity="0.16" stroke-width="0.7" stroke-linecap="round"/>`;
    }).join('');
    const perf = Array.from({ length: 15 }, (_, r) => {
      const y = 19 + r * 6;
      return `<circle cx="91.6" cy="${y}" r="0.75"/><circle cx="95" cy="${y + 3}" r="0.75"/>`;
    }).join('');
    return `
    <defs>
      <linearGradient id="ir-oh-amb" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#F7C04A"/>
        <stop offset="1" style="stop-color: var(--ir-accent)"/>
      </linearGradient>
      <radialGradient id="ir-oh-aura" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" style="stop-color: var(--ir-accent); stop-opacity: 0.85"/>
        <stop offset="0.6" style="stop-color: var(--ir-accent); stop-opacity: 0.28"/>
        <stop offset="1" style="stop-color: var(--ir-accent); stop-opacity: 0"/>
      </radialGradient>
    </defs>
    <ellipse cx="122" cy="124" rx="66" ry="4.6" fill="currentColor" opacity="0.14"/>
    <ellipse class="ir-art-glow ir-heat-aura" cx="134" cy="60" rx="80" ry="58" fill="url(#ir-oh-aura)" opacity="0.32"/>
    <!-- Rear crossbar and casters -->
    <rect x="118" y="107.5" width="62" height="3.6" rx="1.8" fill="currentColor" opacity="0.26"/>
    <circle cx="125" cy="114.5" r="3.6" fill="currentColor" opacity="0.32"/>
    <circle cx="176" cy="113" r="3.3" fill="currentColor" opacity="0.28"/>
    <!-- Rear carry handle -->
    <rect x="176.5" y="18" width="6" height="15" rx="3" fill="none" stroke="currentColor" stroke-opacity="0.38" stroke-width="1.6"/>
    <!-- M-fins -->
    ${fins}
    <!-- Perforated side rail -->
    <rect x="88" y="10" width="11" height="101" rx="4" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-opacity="0.26" stroke-width="0.9"/>
    <g fill="currentColor" opacity="0.42">${perf}</g>
    <!-- Front crossbar and casters -->
    <rect x="58" y="111" width="56" height="4" rx="2" fill="currentColor" opacity="0.36"/>
    <circle cx="63" cy="120" r="4.3" fill="currentColor" opacity="0.5"/>
    <circle cx="109" cy="120.5" r="4.6" fill="currentColor" opacity="0.5"/>
    <circle cx="63" cy="120" r="1.4" fill="#0d1117" opacity="0.6"/>
    <circle cx="109" cy="120.5" r="1.5" fill="#0d1117" opacity="0.6"/>
    <!-- Black glass control panel -->
    <rect x="59" y="7" width="31" height="105" rx="6.5" fill="#0d1117" fill-opacity="0.92" stroke="currentColor" stroke-opacity="0.36" stroke-width="1.1"/>
    <rect x="61.4" y="10" width="1.1" height="99" rx="0.55" fill="#ffffff" opacity="0.07"/>
    <g class="ir-heat-display">
      <g fill="#ffffff" opacity="0.4">
        <circle cx="68" cy="17.5" r="0.7"/><circle cx="71.5" cy="17.5" r="0.7"/><circle cx="75" cy="17.5" r="0.7"/><circle cx="78.5" cy="17.5" r="0.7"/><circle cx="82" cy="17.5" r="0.7"/>
      </g>
      <text class="ir-heat-readout" x="74.5" y="31" text-anchor="middle" font-size="10.5" font-weight="600" font-family="ui-monospace, SFMono-Regular, monospace" fill="#ffffff" opacity="0.94">72</text>
      <rect class="ir-heat-seg ir-heat-seg-1" x="65.5" y="35.5" width="5.4" height="1.5" rx="0.75" fill="#ffffff"/>
      <rect class="ir-heat-seg ir-heat-seg-2" x="72" y="35.5" width="5.4" height="1.5" rx="0.75" fill="#ffffff"/>
      <rect class="ir-heat-seg ir-heat-seg-3" x="78.5" y="35.5" width="5.4" height="1.5" rx="0.75" fill="#ffffff"/>
    </g>
    <g fill="#ffffff" opacity="0.24">
      <circle cx="66.5" cy="45" r="0.8"/><circle cx="71.5" cy="45" r="0.8"/><circle cx="76.5" cy="45" r="0.8"/><circle cx="81.5" cy="45" r="0.8"/>
    </g>
    <!-- Ambient temperature bar -->
    <rect class="ir-art-glow ir-heat-ambient" x="73.4" y="58" width="2.4" height="38" rx="1.2" fill="url(#ir-oh-amb)" opacity="0.92"/>
    <rect x="70.6" y="103.6" width="8" height="1.5" rx="0.75" fill="#ffffff" opacity="0.4"/>
    <!-- Convection warmth rising from the fins -->
    <g class="ir-art-glow ir-heat-waves ir-anim-shimmer" fill="none" stroke="var(--ir-accent)" stroke-width="1.5" stroke-linecap="round" opacity="0.58">
      <path d="M112 9 Q115 5.5 112 2"/>
      <path d="M131 10 Q134 6.5 131 3"/>
      <path d="M150 11 Q153 7.5 150 4"/>
      <path d="M168 12 Q171 8.5 168 5"/>
    </g>
  `;
  },

  ac: () => `
    <ellipse class="ir-art-glow" cx="120" cy="84" rx="82" ry="28" fill="var(--ir-accent)" opacity="0.10"/>
    <!-- Wall-mount indoor unit body -->
    <rect x="34" y="24" width="172" height="54" rx="12" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-opacity="0.30" stroke-width="1.2"/>
    <line x1="42" y1="36" x2="198" y2="36" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"/>
    <!-- Status display pill -->
    <rect x="160" y="42" width="32" height="12" rx="4" fill="#0d1117" opacity="0.65"/>
    <circle class="ir-art-glow" cx="168" cy="48" r="2.2" fill="var(--ir-accent)"/>
    <rect x="174" y="46.5" width="12" height="3" rx="1.5" fill="currentColor" opacity="0.45"/>
    <!-- Bottom motorized louver vent -->
    <rect x="46" y="64" width="148" height="10" rx="4" fill="#0d1117" opacity="0.48"/>
    <line x1="50" y1="69" x2="190" y2="69" stroke="currentColor" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>
    <!-- Cool airflow streamlines -->
    <path class="ir-art-glow" d="M68 84 Q74 98 66 112 M102 84 Q108 100 100 116 M138 84 Q144 100 136 116 M172 84 Q178 98 170 112" fill="none" stroke="var(--ir-accent)" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>
  `,

  tower_fan: () => `
    <ellipse cx="120" cy="121" rx="44" ry="5" fill="currentColor" opacity="0.16"/>
    <ellipse class="ir-art-glow" cx="120" cy="64" rx="60" ry="38" fill="var(--ir-accent)" opacity="0.10"/>
    <!-- Weighted pedestal base -->
    <path d="M90 118 C92 110 148 110 150 118 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-opacity="0.32" stroke-width="1"/>
    <!-- Sleek cylindrical tower column -->
    <rect x="104" y="16" width="32" height="96" rx="14" fill="currentColor" fill-opacity="0.20" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.2"/>
    <!-- Front vertical airflow slot -->
    <rect x="115" y="34" width="10" height="64" rx="5" fill="#0d1117" opacity="0.56"/>
    <line x1="120" y1="38" x2="120" y2="94" stroke="var(--ir-accent)" stroke-width="1.5" stroke-dasharray="3 4" opacity="0.72"/>
    <!-- Top cap display dot -->
    <circle class="ir-art-glow" cx="120" cy="24" r="2.8" fill="var(--ir-accent)"/>
    <!-- Symmetrical breeze streamlines -->
    <path class="ir-art-glow" d="M84 48 Q72 52 60 48 M80 66 Q66 70 52 66 M84 84 Q72 88 60 84 M156 48 Q168 52 180 48 M160 66 Q174 70 188 66 M156 84 Q168 88 180 84" fill="none" stroke="var(--ir-accent)" stroke-width="1.6" stroke-linecap="round" opacity="0.52"/>
  `,

  ceiling_fan: () => `
    <circle class="ir-art-glow" cx="120" cy="66" r="46" fill="var(--ir-accent)" opacity="0.10"/>
    <!-- 4 balanced blades -->
    <g fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.30" stroke-width="1.1">
      <rect x="111" y="12" width="18" height="44" rx="9"/>
      <rect x="111" y="76" width="18" height="44" rx="9"/>
      <rect x="66" y="57" width="44" height="18" rx="9"/>
      <rect x="130" y="57" width="44" height="18" rx="9"/>
    </g>
    <!-- Central motor & light dome -->
    <circle cx="120" cy="66" r="18" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-opacity="0.4" stroke-width="1.2"/>
    <circle class="ir-art-glow" cx="120" cy="66" r="9.5" fill="var(--ir-accent)" opacity="0.65"/>
  `,

  air_purifier: () => `
    <ellipse cx="120" cy="120" rx="46" ry="5" fill="currentColor" opacity="0.15"/>
    <ellipse class="ir-art-glow" cx="120" cy="44" rx="54" ry="26" fill="var(--ir-accent)" opacity="0.12"/>
    <!-- Cylindrical body -->
    <rect x="86" y="24" width="68" height="92" rx="16" fill="currentColor" fill-opacity="0.20" stroke="currentColor" stroke-opacity="0.30" stroke-width="1.2"/>
    <!-- Top air-quality ring -->
    <ellipse class="ir-art-glow" cx="120" cy="30" rx="22" ry="4.5" fill="none" stroke="var(--ir-accent)" stroke-width="2.4" opacity="0.85"/>
    <!-- Intake grille matrix -->
    <g fill="currentColor" opacity="0.36">
      <rect x="96" y="54" width="48" height="3" rx="1.5"/>
      <rect x="96" y="62" width="48" height="3" rx="1.5"/>
      <rect x="96" y="70" width="48" height="3" rx="1.5"/>
      <rect x="96" y="78" width="48" height="3" rx="1.5"/>
      <rect x="96" y="86" width="48" height="3" rx="1.5"/>
      <rect x="96" y="94" width="48" height="3" rx="1.5"/>
      <rect x="96" y="102" width="48" height="3" rx="1.5"/>
    </g>
  `,

  bladeless_purifier: () => `
    <ellipse cx="120" cy="126" rx="30" ry="3.5" fill="currentColor" opacity="0.16"/>
    <!-- Ambient purifying aura breathing softly inside the tall slender Air Multiplier loop -->
    <ellipse class="ir-art-glow ir-anim-breathe" cx="120" cy="43" rx="22" ry="36" fill="var(--ir-accent)" opacity="0.14"/>

    <!-- Slender tall Dyson HP01 Air Multiplier oval loop (~4:1 real height-to-width proportion) -->
    <rect x="105" y="6" width="30" height="74" rx="15" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.38" stroke-width="1.3"/>
    <rect x="110.5" y="12" width="19" height="62" rx="9.5" fill="#0d1117" fill-opacity="0.60" stroke="currentColor" stroke-opacity="0.22" stroke-width="0.9"/>
    <!-- Inner illuminated airflow aperture lip -->
    <rect class="ir-art-glow ir-anim-breathe" x="111.8" y="13.5" width="16.4" height="59" rx="8.2" fill="none" stroke="var(--ir-accent)" stroke-width="1.25" opacity="0.72"/>

    <!-- Slim neck collar + micro LED numeric readout -->
    <path d="M107 79 C107 77.5 133 77.5 133 79 L135 87 L105 87 Z" fill="currentColor" fill-opacity="0.27" stroke="currentColor" stroke-opacity="0.34" stroke-width="0.95"/>
    <rect x="114.5" y="80" width="11" height="5.5" rx="2.2" fill="#0d1117" opacity="0.78"/>
    <text x="120" y="84.3" text-anchor="middle" font-size="5" font-weight="600" font-family="ui-monospace, monospace" fill="var(--ir-accent)" opacity="0.95">70</text>

    <!-- Tall slender 360° micro-perforated cylindrical HEPA filter base -->
    <rect x="105" y="87" width="30" height="35" rx="4.5" fill="currentColor" fill-opacity="0.20" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.15"/>
    <g fill="currentColor" opacity="0.36">
      <circle cx="110" cy="92.5" r="0.9"/><circle cx="115" cy="92.5" r="0.9"/><circle cx="120" cy="92.5" r="0.9"/><circle cx="125" cy="92.5" r="0.9"/><circle cx="130" cy="92.5" r="0.9"/>
      <circle cx="112.5" cy="97.5" r="0.9"/><circle cx="117.5" cy="97.5" r="0.9"/><circle cx="122.5" cy="97.5" r="0.9"/><circle cx="127.5" cy="97.5" r="0.9"/>
      <circle cx="110" cy="102.5" r="0.9"/><circle cx="115" cy="102.5" r="0.9"/><circle cx="120" cy="102.5" r="0.9"/><circle cx="125" cy="102.5" r="0.9"/><circle cx="130" cy="102.5" r="0.9"/>
      <circle cx="112.5" cy="107.5" r="0.9"/><circle cx="117.5" cy="107.5" r="0.9"/><circle cx="122.5" cy="107.5" r="0.9"/><circle cx="127.5" cy="107.5" r="0.9"/>
      <circle cx="110" cy="112.5" r="0.9"/><circle cx="115" cy="112.5" r="0.9"/><circle cx="120" cy="112.5" r="0.9"/><circle cx="125" cy="112.5" r="0.9"/><circle cx="130" cy="112.5" r="0.9"/>
      <circle cx="112.5" cy="117.5" r="0.9"/><circle cx="117.5" cy="117.5" r="0.9"/><circle cx="122.5" cy="117.5" r="0.9"/><circle cx="127.5" cy="117.5" r="0.9"/>
    </g>
    <!-- Weighted base pedestal disc -->
    <rect x="100" y="121.5" width="40" height="3.2" rx="1.6" fill="currentColor" opacity="0.36"/>

    <!-- Subtle animated laminar airflow streams gliding outward from the tall loop -->
    <g class="ir-art-glow ir-anim-flow-l" fill="none" stroke="var(--ir-accent)" stroke-width="1.45" stroke-linecap="round">
      <path d="M97 26 Q78 24 58 28"/>
      <path d="M95 43 Q74 41 52 45"/>
      <path d="M97 60 Q78 58 60 62"/>
    </g>
    <g class="ir-art-glow ir-anim-flow-r" fill="none" stroke="var(--ir-accent)" stroke-width="1.45" stroke-linecap="round">
      <path d="M143 26 Q162 24 182 28"/>
      <path d="M145 43 Q166 41 188 45"/>
      <path d="M143 60 Q162 58 180 62"/>
    </g>
    <!-- Gentle purified air micro-particles -->
    <circle class="ir-art-glow ir-anim-float-1" cx="84" cy="34" r="1.4" fill="var(--ir-accent)" opacity="0.6"/>
    <circle class="ir-art-glow ir-anim-float-2" cx="156" cy="52" r="1.4" fill="var(--ir-accent)" opacity="0.6"/>
    <circle class="ir-art-glow ir-anim-float-1" cx="164" cy="31" r="1.15" fill="var(--ir-accent)" opacity="0.5"/>
  `,

  humidifier: () => `
    <ellipse cx="120" cy="120" rx="44" ry="5" fill="currentColor" opacity="0.15"/>
    <ellipse class="ir-art-glow" cx="120" cy="34" rx="42" ry="24" fill="var(--ir-accent)" opacity="0.13"/>
    <!-- Rising vapor wisps -->
    <path class="ir-art-glow" d="M112 36 Q106 24 114 14 M120 34 Q126 21 120 10 M128 36 Q134 24 126 14" fill="none" stroke="var(--ir-accent)" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
    <!-- Ceramic reservoir vessel -->
    <path d="M90 46 C90 40 150 40 150 46 L154 106 C154 114 144 118 120 118 C96 118 86 114 86 106 Z" fill="currentColor" fill-opacity="0.20" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.2"/>
    <!-- Water level sight window -->
    <rect x="116" y="58" width="8" height="44" rx="4" fill="#0d1117" opacity="0.5"/>
    <rect class="ir-art-glow" x="117.5" y="72" width="5" height="28.5" rx="2.5" fill="var(--ir-accent)" opacity="0.8"/>
  `,

  fireplace: () => `
    <ellipse cx="120" cy="120" rx="84" ry="5" fill="currentColor" opacity="0.15"/>
    <!-- Hearth outer frame -->
    <rect x="38" y="26" width="164" height="88" rx="12" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-opacity="0.30" stroke-width="1.2"/>
    <!-- Dark firebox recess -->
    <rect x="52" y="38" width="136" height="64" rx="8" fill="#0c1016" opacity="0.82"/>
    <ellipse class="ir-art-glow" cx="120" cy="84" rx="54" ry="20" fill="var(--ir-accent)" opacity="0.28"/>
    <!-- Geometric layered embers & flame silhouettes -->
    <path class="ir-art-glow" d="M84 96 C84 78 96 72 96 58 C104 68 106 80 106 96 Z" fill="var(--ir-accent)" opacity="0.55"/>
    <path class="ir-art-glow" d="M108 96 C108 70 120 62 120 46 C132 62 134 74 134 96 Z" fill="var(--ir-accent)" opacity="0.88"/>
    <path class="ir-art-glow" d="M134 96 C134 78 144 72 146 60 C154 70 156 80 156 96 Z" fill="var(--ir-accent)" opacity="0.55"/>
    <!-- Ember bed rail -->
    <rect x="66" y="94" width="108" height="4" rx="2" fill="var(--ir-accent)" opacity="0.72"/>
  `,

  tv: () => `
    <ellipse cx="120" cy="121" rx="56" ry="4.5" fill="currentColor" opacity="0.15"/>
    <!-- Cantilevered stand -->
    <rect x="112" y="102" width="16" height="14" rx="2" fill="currentColor" fill-opacity="0.28"/>
    <rect x="86" y="114" width="68" height="5" rx="2.5" fill="currentColor" fill-opacity="0.36"/>
    <!-- Thin bezel panel -->
    <rect x="34" y="16" width="172" height="88" rx="9" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.3"/>
    <rect x="40" y="22" width="160" height="76" rx="5" fill="#0b1018" opacity="0.82"/>
    <!-- Subtle ambient screen glow -->
    <ellipse class="ir-art-glow" cx="120" cy="60" rx="62" ry="26" fill="var(--ir-accent)" opacity="0.20"/>
    <path d="M48 28 L108 28 L76 92 L48 92 Z" fill="#ffffff" opacity="0.04"/>
    <circle class="ir-art-glow" cx="120" cy="101" r="1.8" fill="var(--ir-accent)"/>
  `,

  projector: () => `
    <ellipse cx="120" cy="118" rx="64" ry="5" fill="currentColor" opacity="0.15"/>
    <!-- Optical light beam -->
    <polygon class="ir-art-glow" points="148,50 226,24 226,104 148,78" fill="var(--ir-accent)" opacity="0.16"/>
    <!-- Projector chassis -->
    <rect x="36" y="42" width="124" height="54" rx="12" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.2"/>
    <!-- Side cooling vents -->
    <g fill="currentColor" opacity="0.32">
      <rect x="48" y="54" width="26" height="3" rx="1.5"/>
      <rect x="48" y="62" width="26" height="3" rx="1.5"/>
      <rect x="48" y="70" width="26" height="3" rx="1.5"/>
      <rect x="48" y="78" width="26" height="3" rx="1.5"/>
    </g>
    <!-- Precision optical lens barrel -->
    <circle cx="132" cy="69" r="19" fill="#0b1018" stroke="currentColor" stroke-opacity="0.4" stroke-width="2"/>
    <circle cx="132" cy="69" r="12" fill="none" stroke="var(--ir-accent)" stroke-width="1.5" opacity="0.72"/>
    <circle class="ir-art-glow" cx="132" cy="69" r="6" fill="var(--ir-accent)" opacity="0.65"/>
  `,

  soundbar: () => `
    <ellipse cx="120" cy="108" rx="92" ry="5" fill="currentColor" opacity="0.14"/>
    <ellipse class="ir-art-glow" cx="120" cy="68" rx="88" ry="26" fill="var(--ir-accent)" opacity="0.12"/>
    <!-- Horizontal acoustic bar -->
    <rect x="24" y="52" width="192" height="34" rx="14" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.2"/>
    <!-- Driver domes behind grille -->
    <circle cx="52" cy="69" r="10" fill="currentColor" fill-opacity="0.16"/>
    <circle cx="88" cy="69" r="8" fill="currentColor" fill-opacity="0.16"/>
    <circle cx="152" cy="69" r="8" fill="currentColor" fill-opacity="0.16"/>
    <circle cx="188" cy="69" r="10" fill="currentColor" fill-opacity="0.16"/>
    <!-- Center LED status bar -->
    <rect class="ir-art-glow" x="108" y="66.5" width="24" height="5" rx="2.5" fill="var(--ir-accent)" opacity="0.88"/>
    <!-- Subtle sound wave arcs -->
    <path class="ir-art-glow" d="M88 38 Q120 26 152 38 M98 44 Q120 36 142 44" fill="none" stroke="var(--ir-accent)" stroke-width="1.6" stroke-linecap="round" opacity="0.52"/>
  `,

  avr: () => `
    <ellipse cx="120" cy="116" rx="86" ry="5" fill="currentColor" opacity="0.15"/>
    <!-- Hi-fi amplifier faceplate -->
    <rect x="30" y="34" width="180" height="72" rx="10" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.2"/>
    <!-- Left input knob & right master volume knob -->
    <circle cx="56" cy="70" r="14" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.38" stroke-width="1.5"/>
    <circle cx="184" cy="70" r="16" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-opacity="0.42" stroke-width="1.5"/>
    <line x1="184" y1="58" x2="184" y2="64" stroke="var(--ir-accent)" stroke-width="2" stroke-linecap="round"/>
    <!-- Center OLED display window -->
    <rect x="82" y="48" width="76" height="28" rx="5" fill="#0b1018" opacity="0.82"/>
    <rect class="ir-art-glow" x="92" y="60" width="38" height="4" rx="2" fill="var(--ir-accent)" opacity="0.85"/>
    <rect x="136" y="60" width="12" height="4" rx="2" fill="currentColor" opacity="0.35"/>
    <!-- Bottom selector pips -->
    <g fill="currentColor" opacity="0.35">
      <rect x="88" y="86" width="12" height="5" rx="2"/>
      <rect x="106" y="86" width="12" height="5" rx="2"/>
      <rect x="124" y="86" width="12" height="5" rx="2"/>
      <rect x="142" y="86" width="12" height="5" rx="2"/>
    </g>
  `,

  media_box: () => `
    <ellipse cx="120" cy="108" rx="62" ry="5" fill="currentColor" opacity="0.16"/>
    <ellipse class="ir-art-glow" cx="120" cy="68" rx="64" ry="28" fill="var(--ir-accent)" opacity="0.12"/>
    <!-- Minimalist matte media puck -->
    <rect x="64" y="48" width="112" height="46" rx="16" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.2"/>
    <path d="M78 55 L162 55" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.5" stroke-linecap="round"/>
    <!-- Front IR/power pill -->
    <circle class="ir-art-glow" cx="120" cy="74" r="4" fill="var(--ir-accent)"/>
    <path class="ir-art-glow" d="M104 38 A22 22 0 0 1 136 38 M96 31 A32 32 0 0 1 144 31" fill="none" stroke="var(--ir-accent)" stroke-width="1.7" stroke-linecap="round" opacity="0.58"/>
  `,

  led_strip: () => `
    <ellipse class="ir-art-glow" cx="120" cy="74" rx="92" ry="34" fill="var(--ir-accent)" opacity="0.22"/>
    <!-- Aluminum diffuser channel -->
    <rect x="28" y="54" width="184" height="22" rx="11" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.2"/>
    <!-- Luminous LED core -->
    <rect class="ir-art-glow" x="36" y="61" width="168" height="8" rx="4" fill="var(--ir-accent)" opacity="0.9"/>
    <!-- Subtle diode nodes -->
    <g fill="#ffffff" opacity="0.55">
      <circle cx="52" cy="65" r="2"/>
      <circle cx="86" cy="65" r="2"/>
      <circle cx="120" cy="65" r="2"/>
      <circle cx="154" cy="65" r="2"/>
      <circle cx="188" cy="65" r="2"/>
    </g>
  `,

  lamp: () => `
    <ellipse cx="120" cy="120" rx="38" ry="4.5" fill="currentColor" opacity="0.16"/>
    <!-- Volumetric downward light cone -->
    <polygon class="ir-art-glow" points="92,52 148,52 174,118 66,118" fill="var(--ir-accent)" opacity="0.16"/>
    <!-- Lamp stem & base -->
    <rect x="117" y="52" width="6" height="62" rx="3" fill="currentColor" fill-opacity="0.34"/>
    <rect x="96" y="112" width="48" height="7" rx="3.5" fill="currentColor" fill-opacity="0.32"/>
    <!-- Sculpted dome shade -->
    <path d="M84 52 C88 22 152 22 156 52 Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-opacity="0.36" stroke-width="1.2"/>
    <rect class="ir-art-glow" x="94" y="49" width="52" height="4" rx="2" fill="var(--ir-accent)" opacity="0.9"/>
  `,

  candles: () => `
    <ellipse cx="120" cy="120" rx="54" ry="5" fill="currentColor" opacity="0.15"/>
    <circle class="ir-art-glow" cx="102" cy="36" r="24" fill="var(--ir-accent)" opacity="0.18"/>
    <circle class="ir-art-glow" cx="140" cy="52" r="20" fill="var(--ir-accent)" opacity="0.15"/>
    <!-- Tall pillar -->
    <rect x="86" y="46" width="32" height="70" rx="7" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.30" stroke-width="1.2"/>
    <path class="ir-art-glow" d="M102 22 C108 32 108 40 102 43 C96 40 96 32 102 22 Z" fill="var(--ir-accent)" opacity="0.92"/>
    <!-- Shorter pillar -->
    <rect x="124" y="64" width="30" height="52" rx="7" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.2"/>
    <path class="ir-art-glow" d="M139 42 C144 50 144 58 139 60 C134 58 134 50 139 42 Z" fill="var(--ir-accent)" opacity="0.88"/>
  `,

  blinds: () => `
    <!-- Window frame -->
    <rect x="50" y="16" width="140" height="100" rx="10" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-opacity="0.30" stroke-width="1.4"/>
    <!-- Top headrail -->
    <rect x="46" y="14" width="148" height="12" rx="4" fill="currentColor" fill-opacity="0.32"/>
    <!-- Even horizontal slats -->
    <g fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-opacity="0.20" stroke-width="0.8">
      <rect x="56" y="32" width="128" height="7" rx="2"/>
      <rect x="56" y="44" width="128" height="7" rx="2"/>
      <rect x="56" y="56" width="128" height="7" rx="2"/>
      <rect x="56" y="68" width="128" height="7" rx="2"/>
    </g>
    <!-- Bottom weighted rail & daylight peek -->
    <rect class="ir-art-glow" x="56" y="80" width="128" height="4.5" rx="2" fill="var(--ir-accent)" opacity="0.82"/>
    <rect class="ir-art-glow" x="58" y="90" width="124" height="20" rx="3" fill="var(--ir-accent)" opacity="0.12"/>
  `,

  vacuum: () => `
    <ellipse cx="120" cy="118" rx="46" ry="5" fill="currentColor" opacity="0.15"/>
    <circle class="ir-art-glow" cx="120" cy="64" r="48" fill="var(--ir-accent)" opacity="0.11"/>
    <!-- Low-profile robot disc -->
    <circle cx="120" cy="64" r="42" fill="currentColor" fill-opacity="0.20" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.4"/>
    <!-- Front bumper seam -->
    <path d="M84 46 A40 40 0 0 1 156 46" fill="none" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.8" stroke-linecap="round"/>
    <!-- LiDAR turret -->
    <circle cx="120" cy="54" r="14" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-opacity="0.40" stroke-width="1.2"/>
    <circle class="ir-art-glow" cx="120" cy="54" r="6" fill="var(--ir-accent)" opacity="0.82"/>
    <!-- Dock button pip -->
    <rect x="110" y="80" width="20" height="4" rx="2" fill="currentColor" opacity="0.38"/>
  `,

  custom: () => `
    <ellipse cx="120" cy="118" rx="40" ry="4.5" fill="currentColor" opacity="0.14"/>
    <circle class="ir-art-glow" cx="120" cy="40" r="34" fill="var(--ir-accent)" opacity="0.12"/>
    <!-- IR waves above handset -->
    <path class="ir-art-glow" d="M104 28 A22 22 0 0 1 136 28 M96 20 A32 32 0 0 1 144 20" fill="none" stroke="var(--ir-accent)" stroke-width="1.9" stroke-linecap="round" opacity="0.72"/>
    <!-- Universal handset silhouette -->
    <rect x="98" y="34" width="44" height="80" rx="13" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.2"/>
    <rect class="ir-art-glow" x="108" y="44" width="24" height="8" rx="4" fill="var(--ir-accent)" opacity="0.82"/>
    <g fill="currentColor" opacity="0.34">
      <rect x="108" y="58" width="10" height="10" rx="3"/>
      <rect x="122" y="58" width="10" height="10" rx="3"/>
      <rect x="108" y="72" width="10" height="10" rx="3"/>
      <rect x="122" y="72" width="10" height="10" rx="3"/>
      <rect x="108" y="86" width="10" height="10" rx="3"/>
      <rect x="122" y="86" width="10" height="10" rx="3"/>
    </g>
  `,
};

export function renderDeviceSvgMarkup(deviceType, label = 'Device illustration') {
  const fn = SVG_SHAPES[deviceType] || SVG_SHAPES.custom;
  const safeLabel = String(label || 'Device illustration').replace(/"/g, '&quot;');
  return `<svg class="ir-art-svg" viewBox="0 0 240 132" role="img" aria-label="${safeLabel}">${fn()}</svg>`;
}

/**
 * Smart client-side image processor for imported device photos / product cutouts.
 * - Detects alpha transparency (e.g. PNG cutouts) and trims excessive blank alpha margins.
 * - Resizes cleanly onto a HiDPI canvas while preserving aspect ratio (no squishing).
 * - Encodes as WebP (or PNG/JPEG fallback) and guarantees payload fits comfortably in HA storage.
 */
export async function processUploadedImage(file, { maxWidth = 520, maxHeight = 320, maxBytes = 180_000 } = {}) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPEG, or WebP image file.');
  }

  const bitmap = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('This file could not be decoded as an image.'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  const srcW = bitmap.naturalWidth || bitmap.width;
  const srcH = bitmap.naturalHeight || bitmap.height;
  if (!srcW || !srcH) throw new Error('Image has invalid dimensions.');

  // First draw to an analysis canvas (capped at 600px) to inspect alpha & auto-trim empty margins.
  const probeScale = Math.min(1, 600 / Math.max(srcW, srcH));
  const probeW = Math.max(1, Math.round(srcW * probeScale));
  const probeH = Math.max(1, Math.round(srcH * probeScale));
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = probeW;
  probeCanvas.height = probeH;
  const pCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
  pCtx.drawImage(bitmap, 0, 0, probeW, probeH);

  let hasAlpha = false;
  let cropX = 0;
  let cropY = 0;
  let cropW = srcW;
  let cropH = srcH;

  try {
    const pixels = pCtx.getImageData(0, 0, probeW, probeH).data;
    let minX = probeW;
    let minY = probeH;
    let maxX = 0;
    let maxY = 0;
    let transparentCount = 0;
    for (let y = 0; y < probeH; y += 1) {
      for (let x = 0; x < probeW; x += 1) {
        const a = pixels[(y * probeW + x) * 4 + 3];
        if (a < 245) transparentCount += 1;
        if (a > 16) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    hasAlpha = transparentCount > probeW * probeH * 0.02;
    if (hasAlpha && maxX > minX && maxY > minY) {
      // Trim outer transparent dead space with a small 3% breathing margin.
      const padX = Math.round((maxX - minX) * 0.03);
      const padY = Math.round((maxY - minY) * 0.03);
      const bx0 = Math.max(0, minX - padX);
      const by0 = Math.max(0, minY - padY);
      const bx1 = Math.min(probeW - 1, maxX + padX);
      const by1 = Math.min(probeH - 1, maxY + padY);
      cropX = Math.round(bx0 / probeScale);
      cropY = Math.round(by0 / probeScale);
      cropW = Math.max(1, Math.round((bx1 - bx0 + 1) / probeScale));
      cropH = Math.max(1, Math.round((by1 - by0 + 1) / probeScale));
    }
  } catch {
    /* ignore canvas readback errors */
  }

  let scale = Math.min(1, maxWidth / cropW, maxHeight / cropH);
  const encode = (w, h, mime, quality) => {
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (!hasAlpha && mime === 'image/jpeg') {
      ctx.fillStyle = '#14181f';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(bitmap, cropX, cropY, cropW, cropH, 0, 0, w, h);
    return out.toDataURL(mime, quality);
  };

  // Prefer WebP (supports both crisp alpha and compact photos); gracefully fall back to PNG/JPEG.
  const testWebp = document.createElement('canvas').toDataURL('image/webp');
  const canWebp = testWebp.startsWith('data:image/webp');
  const preferredMime = canWebp ? 'image/webp' : (hasAlpha ? 'image/png' : 'image/jpeg');

  let outW = Math.max(1, Math.round(cropW * scale));
  let outH = Math.max(1, Math.round(cropH * scale));
  let quality = 0.86;
  let dataUrl = encode(outW, outH, preferredMime, quality);

  // Step down quality or dimensions if still above storage budget.
  for (let attempt = 0; attempt < 5 && dataUrl.length > maxBytes; attempt += 1) {
    if (quality > 0.62 && preferredMime !== 'image/png') {
      quality = Number((quality - 0.1).toFixed(2));
    } else {
      outW = Math.max(120, Math.round(outW * 0.82));
      outH = Math.max(80, Math.round(outH * 0.82));
    }
    dataUrl = encode(outW, outH, preferredMime, quality);
  }

  if (dataUrl.length > 250_000) {
    throw new Error('Image is still too large after compression. Try a smaller photo.');
  }

  return {
    dataUrl,
    width: outW,
    height: outH,
    hasAlpha,
    bytes: Math.round((dataUrl.length * 3) / 4),
    suggestedFit: hasAlpha ? 'contain' : 'cover',
  };
}
