// the viewer's own styles, scoped by the btv- prefix. a site restyles it through the custom properties on .btv or by
// overriding the classes
export const VIEWER_CSS = `
.btv {
  --btv-background: #0f1012;
  --btv-surface: rgba(15, 16, 18, 0.78);
  --btv-text: #e8e9ec;
  --btv-muted: #9a9ea8;
  --btv-line: #2a2d33;
  --btv-control: #1d1f24;
  --btv-control-hover: #272a30;
  --btv-focus: #8ab4f8;
  --btv-held: rgba(255, 255, 255, 0.18);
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
.btv-inputs {
  position: absolute; bottom: 8px; left: 8px; right: 8px; display: flex; flex-wrap: wrap; gap: 6px;
  pointer-events: none;
}
.btv-input-player { background: var(--btv-surface); border-radius: 4px; padding: 4px 6px; }
.btv-input-head { display: flex; gap: 8px; align-items: baseline; margin-bottom: 3px; }
.btv-input-move { color: var(--btv-muted); font-size: 12px; min-width: 7em; }
.btv-keys { display: flex; gap: 3px; }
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
`
