// the defaults of the custom properties a site themes the viewer with. they sit inside each var() as its fallback,
// so a value set on .btv or on any parent reaches the viewer
export const THEME_DEFAULTS = {
  background: '#0f1012',
  surface: 'rgba(15, 16, 18, 0.78)',
  text: '#e8e9ec',
  muted: '#9a9ea8',
  line: '#2a2d33',
  control: '#1d1f24',
  'control-hover': '#272a30',
  accent: '#e8e9ec',
  focus: '#8ab4f8',
  held: 'rgba(255, 255, 255, 0.18)',
  radius: '6px',
} as const

type ThemeName = keyof typeof THEME_DEFAULTS

function isThemeName(name: string): name is ThemeName {
  return name in THEME_DEFAULTS
}

// set by the viewer itself on its own elements, so they need no default
const ownProperties = new Set(['reserved'])

function withFallbacks(css: string): string {
  return css.replaceAll(/var\(--btv-([a-z-]+)\)/g, (written, name: string) => {
    if (ownProperties.has(name)) {
      return written
    }

    if (!isThemeName(name)) {
      throw new Error(`viewer styles: --btv-${name} has no default`)
    }

    return `var(--btv-${name}, ${THEME_DEFAULTS[name]})`
  })
}

// the viewer's own styles, scoped by the btv- prefix. a site restyles it through the --btv- custom properties, set on
// .btv or any parent, or by overriding the classes
export const VIEWER_CSS = withFallbacks(`
.btv {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  background: var(--btv-background);
  color: var(--btv-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.3;
  border-radius: var(--btv-radius);
  container-type: inline-size;
}
.btv:focus-visible { outline: 2px solid var(--btv-focus); outline-offset: 2px; }
.btv-stage {
  position: relative; width: 100%; overflow: hidden;
  border-radius: var(--btv-radius) var(--btv-radius) 0 0;
}
.btv-canvas { display: block; width: 100%; height: 100%; }
.btv-canvas[data-clickable='true'] { cursor: pointer; }
/* the stage takes the whole screen in any shape, with the bar and the page's content over its bottom edge */
.btv:fullscreen { border-radius: 0; overflow: hidden; }
.btv:fullscreen .btv-stage { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 0; }
.btv:fullscreen .btv-under {
  position: absolute; left: 0; right: 0; bottom: 0; padding: 48px 16px 8px; box-sizing: border-box;
  background: linear-gradient(
    to top,
    color-mix(in srgb, var(--btv-background) 88%, transparent),
    color-mix(in srgb, var(--btv-background) 68%, transparent) 55%,
    transparent
  );
  pointer-events: none; transition: opacity 180ms ease-out;
}
.btv-under:empty { display: none; }
.btv:fullscreen .btv-under > * { pointer-events: auto; }
.btv:fullscreen .btv-page { max-height: 40vh; overflow-y: auto; }
.btv:fullscreen .btv-button:hover {
  background: color-mix(in srgb, var(--btv-text) 14%, transparent);
}
/* the muted colour is made for the plain background, not for a stage that shows through it */
.btv:fullscreen .btv-time-total { color: color-mix(in srgb, var(--btv-text), var(--btv-muted)); }
.btv:fullscreen .btv-inputs {
  bottom: max(0px, calc(var(--btv-reserved) - 40px)); transition: bottom 180ms ease-out;
}
.btv:fullscreen[data-idle='true'] { cursor: none; }
.btv:fullscreen[data-idle='true'] .btv-canvas { cursor: none; }
.btv:fullscreen[data-idle='true'] .btv-under { opacity: 0; }
.btv:fullscreen[data-idle='true'] .btv-under > *, .btv:fullscreen[data-waking='true'] .btv-under > * {
  pointer-events: none;
}
.btv:fullscreen[data-idle='true'] .btv-inputs { bottom: 0; }
@media (prefers-reduced-motion: reduce) {
  .btv:fullscreen .btv-under, .btv:fullscreen .btv-inputs { transition: none; }
}
.btv-state {
  position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 20px; padding: 16px; text-align: center;
}
.btv-state-line {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 12px; color: var(--btv-muted);
}
.btv-lineup { display: flex; flex-direction: column; align-items: center; gap: 14px; max-width: 100%; }
.btv-lineup-about { margin: 0; color: var(--btv-muted); }
.btv-lineup-sides { display: grid; gap: 12px 56px; max-width: 100%; }
.btv-lineup-sides[data-columns='2'] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.btv-lineup-sides[data-columns='2'] > .btv-lineup-side:first-child { text-align: right; }
.btv-lineup-side { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.btv-lineup-player { display: flex; flex-direction: column; min-width: 0; }
.btv-lineup-name { font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.btv-lineup-legend { color: var(--btv-muted); }
.btv-progress { position: absolute; left: 0; bottom: 0; height: 2px; background: var(--btv-muted); pointer-events: none; }
.btv-start {
  position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px 0 0 -28px; padding: 0;
  display: flex; align-items: center; justify-content: center; border: 0; border-radius: 50%;
  background: var(--btv-surface); color: var(--btv-text); cursor: pointer;
}
.btv-start .btv-icon { width: 22px; height: 22px; margin-left: 3px; }
.btv-start:focus-visible { outline: 2px solid var(--btv-focus); outline-offset: 2px; }
.btv-inputs {
  position: absolute; left: 0; right: 0; bottom: 0; display: grid; gap: 6px; padding: 8px; pointer-events: none;
}
.btv-input-player { background: var(--btv-surface); border-radius: 4px; padding: 4px 8px; min-width: 0; }
.btv-input-head { display: flex; gap: 8px; align-items: baseline; white-space: nowrap; overflow: hidden; }
.btv-input-name { overflow: hidden; text-overflow: ellipsis; min-width: 0; font-weight: 600; }
.btv-input-move { color: var(--btv-text); flex: none; }
/* one line tall when nothing is held, so the panel never changes height */
.btv-keys { display: flex; gap: 3px; height: 18px; margin-top: 3px; overflow: hidden; }
.btv-key { padding: 1px 5px; border-radius: 3px; font-size: 11px; line-height: 16px; background: var(--btv-held); }
.btv-controls { display: flex; align-items: center; gap: 8px; height: 48px; padding: 0 8px; box-sizing: border-box; }
.btv-bar-end { display: flex; align-items: center; gap: 2px; margin-left: 4px; }
.btv-button {
  appearance: none; height: 34px; box-sizing: border-box; border: 0; background: transparent; color: var(--btv-text);
  font: inherit; border-radius: 6px; padding: 0 10px; cursor: pointer;
}
.btv-button:hover { background: var(--btv-control-hover); }
.btv-button:disabled { cursor: default; color: var(--btv-muted); opacity: 0.5; }
.btv-button:disabled:hover { background: transparent; }
.btv-button:focus-visible, .btv-track:focus-visible, .btv-choice:focus-visible, .btv-toggle input:focus-visible {
  outline: 2px solid var(--btv-focus); outline-offset: 1px;
}
.btv-button[aria-expanded='true'] { background: var(--btv-control-hover); }
.btv-icon-button, .btv-menu-button {
  min-width: 34px; padding: 0; display: inline-flex; align-items: center; justify-content: center;
}
.btv-icon { width: 16px; height: 16px; display: block; }
.btv-speed .btv-menu-button { padding: 0 6px; font-weight: 700; font-variant-numeric: tabular-nums; }
.btv-time { font-variant-numeric: tabular-nums; white-space: nowrap; margin-right: 8px; }
.btv-time-total { color: var(--btv-muted); }
.btv-track {
  position: relative; flex: 1 1 auto; min-width: 60px; height: 24px; display: flex; align-items: center;
  cursor: pointer; touch-action: none; outline-offset: 1px; border-radius: 2px;
}
.btv-track-idle { cursor: default; }
.btv-track-room { flex: 1 1 auto; }
.btv-track-rail { position: relative; width: 100%; height: 4px; border-radius: 2px; background: var(--btv-line); overflow: hidden; }
.btv-track-played { height: 100%; background: var(--btv-accent); }
.btv-track-ko {
  position: absolute; top: 50%; width: 2px; height: 12px; margin: -6px 0 0 -1px;
  box-shadow: 0 0 0 1px var(--btv-background); pointer-events: none;
}
/* above the rail, clear of the KO ticks; the active one reaches down through the rail */
.btv-track-marker {
  position: absolute; top: 0; width: 4px; height: 6px; margin-left: -2px; border-radius: 1px;
  background: var(--btv-accent); opacity: 0.6; pointer-events: none;
}
.btv-track-marker[data-active='true'] { height: 14px; opacity: 1; box-shadow: 0 0 0 1px var(--btv-background); }
.btv-track-thumb {
  position: absolute; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%;
  background: var(--btv-accent); pointer-events: none;
}
.btv-track-tip {
  position: absolute; bottom: 100%; transform: translateX(-50%); padding: 2px 6px; border-radius: 4px;
  background: var(--btv-control); color: var(--btv-text); font-size: 12px; font-variant-numeric: tabular-nums;
  white-space: nowrap; pointer-events: none;
}
.btv-menu { position: relative; }
.btv-menu-panel {
  position: absolute; right: 0; bottom: calc(100% + 8px); z-index: 1; padding: 6px; display: flex;
  flex-direction: column; background: var(--btv-control); border-radius: 8px;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--btv-text) 10%, transparent), 0 12px 32px rgb(0 0 0 / 0.45);
}
.btv-view .btv-menu-panel { width: 272px; box-sizing: border-box; }
/* up to the top of the screen, from the bar's top edge */
.btv:fullscreen .btv-menu-panel {
  max-height: calc(100vh - var(--btv-reserved) + 40px); overflow-y: auto; box-sizing: border-box;
}
.btv-menu-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 34px; padding-left: 8px;
}
.btv-view-speed { display: none; }
.btv-choices { display: flex; gap: 2px; }
.btv-choice {
  appearance: none; height: 30px; border: 0; border-radius: 5px; padding: 0 10px; background: transparent;
  color: var(--btv-muted); font: inherit; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap;
  cursor: pointer;
}
.btv-choice:hover { color: var(--btv-text); }
.btv-choice[aria-pressed='true'] { background: color-mix(in srgb, var(--btv-text) 14%, transparent); color: var(--btv-text); }
.btv-switches {
  display: flex; flex-direction: column; margin-top: 6px; padding-top: 6px;
  border-top: 1px solid color-mix(in srgb, var(--btv-text) 10%, transparent);
}
.btv-toggle {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 32px; padding: 0 8px;
  border-radius: 5px; color: var(--btv-muted); cursor: pointer;
}
.btv-toggle:hover, .btv-toggle:has(input:checked) { color: var(--btv-text); }
.btv-toggle:hover { background: color-mix(in srgb, var(--btv-text) 6%, transparent); }
/* a switch: the knob is the box's own background, so it needs no element beside it */
.btv-toggle input {
  appearance: none; flex: none; width: 30px; height: 18px; margin: 0; border-radius: 9px; cursor: pointer;
  background: radial-gradient(circle at center, var(--btv-text) 6.5px, transparent 7px) left 0 top 0 / 18px 18px no-repeat
    color-mix(in srgb, var(--btv-text) 18%, transparent);
  transition: background-position 120ms ease-out, background-color 120ms ease-out;
}
.btv-toggle input:checked { background-color: var(--btv-accent); background-position: right 0 top 0; }
@media (prefers-reduced-motion: reduce) { .btv-toggle input { transition: none; } }
@container (max-width: 560px) {
  .btv-state { gap: 10px; padding: 8px; }
  .btv-lineup { gap: 8px; }
  .btv-lineup-sides { gap: 6px 24px; }
  .btv-lineup-side { gap: 4px; }
  .btv-lineup-name { font-size: 14px; }
  .btv-controls { gap: 4px; padding: 0 4px; }
  .btv-time { margin-right: 4px; }
  .btv-time-total, .btv-speed { display: none; }
  .btv-bar-end { margin-left: 0; }
  .btv-view-speed { display: flex; }
  .btv-view-speed .btv-choice { padding: 0 7px; }
  .btv-inputs { gap: 4px; padding: 4px; font-size: 11px; }
  .btv-input-player { padding: 3px 5px; }
  .btv-input-head { gap: 5px; }
  /* inside the frame, over the stage, so a host page that clips the viewer still shows all of it */
  .btv-menu { position: static; }
  .btv-view .btv-menu-panel {
    left: 8px; right: 8px; bottom: 56px; width: auto; max-height: calc(100% - 64px); overflow-y: auto;
  }
  .btv:fullscreen .btv-menu-panel { bottom: calc(100% - 48px); }
  .btv-switches { display: grid; grid-template-columns: 1fr 1fr; column-gap: 8px; }
}
`)
