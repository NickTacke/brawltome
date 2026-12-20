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
  focus: '#8ab4f8',
  held: 'rgba(255, 255, 255, 0.18)',
} as const

type ThemeName = keyof typeof THEME_DEFAULTS

function isThemeName(name: string): name is ThemeName {
  return name in THEME_DEFAULTS
}

function withFallbacks(css: string): string {
  return css.replaceAll(/var\(--btv-([a-z-]+)\)/g, (written, name: string) => {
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
  font: 13px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif;
  border-radius: 6px;
  overflow: hidden;
}
.btv:focus-visible { outline: 2px solid var(--btv-focus); outline-offset: 2px; }
.btv-stage { position: relative; width: 100%; }
.btv-canvas { display: block; width: 100%; height: 100%; }
.btv-status {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  color: var(--btv-muted); pointer-events: none;
}
.btv-hud {
  position: absolute; top: 8px; left: 8px; right: 8px; display: flex; flex-wrap: wrap; gap: 6px;
  pointer-events: none;
}
.btv-hud-player { background: var(--btv-surface); border-radius: 4px; padding: 4px 8px; min-width: 76px; }
.btv-hud-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 140px; }
.btv-hud-damage { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
.btv-hud-stocks { color: var(--btv-muted); font-variant-numeric: tabular-nums; }
.btv-hud-out { opacity: 0.5; }
.btv-inputs { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px; border-top: 1px solid var(--btv-line); }
.btv-input-player { background: var(--btv-control); border-radius: 4px; padding: 4px 6px; width: max-content; }
/* the head adds no width, so each panel is as wide as its keys and never changes size mid-playback */
.btv-input-head { display: flex; gap: 8px; align-items: baseline; margin-bottom: 3px; width: 0; min-width: 100%; }
.btv-input-name, .btv-input-move { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.btv-input-name { flex: 1 1 auto; min-width: 0; }
.btv-input-move { color: var(--btv-muted); font-size: 12px; flex: 0 1 9em; }
.btv-keys { display: flex; gap: 3px; white-space: nowrap; }
.btv-key {
  min-width: 18px; padding: 1px 4px; border-radius: 3px; text-align: center; font-size: 11px;
  color: var(--btv-muted); opacity: 0.45;
}
.btv-key[data-held='true'] { background: var(--btv-held); color: var(--btv-text); opacity: 1; }
.btv-controls {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 8px;
  border-top: 1px solid var(--btv-line);
}
.btv-button, .btv-select {
  appearance: none; border: 1px solid var(--btv-line); background: var(--btv-control); color: var(--btv-text);
  font: inherit; border-radius: 4px; padding: 4px 9px; cursor: pointer;
}
.btv-button:hover, .btv-select:hover { background: var(--btv-control-hover); }
.btv-button:focus-visible, .btv-select:focus-visible, .btv-scrub:focus-visible, .btv-toggle input:focus-visible {
  outline: 2px solid var(--btv-focus); outline-offset: 1px;
}
.btv-button[aria-pressed='true'] { background: var(--btv-control-hover); border-color: var(--btv-muted); }
.btv-play { min-width: 4.5em; }
.btv-scrub { flex: 1 1 160px; min-width: 120px; accent-color: var(--btv-text); margin: 0; }
.btv-time { font-variant-numeric: tabular-nums; color: var(--btv-muted); white-space: nowrap; }
.btv-toggles { display: flex; flex-wrap: wrap; gap: 4px 10px; width: 100%; }
.btv-toggle { display: inline-flex; align-items: center; gap: 4px; color: var(--btv-muted); cursor: pointer; }
.btv-toggle input { margin: 0; accent-color: var(--btv-text); }
`)
