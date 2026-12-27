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
const ownProperties = new Set(['reserved', 'shape', 'player', 'fill', 'level', 'lineup-names'])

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
/* its background is the map's picture, laid as the game lays it under a level */
.btv-canvas { display: block; width: 100%; height: 100%; background: left top / cover no-repeat; }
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
.btv:fullscreen :is(.btv-time-total, .btv-icon-button, .btv-menu-button):not(:hover, [aria-expanded='true']) {
  color: color-mix(in srgb, var(--btv-text), var(--btv-muted));
}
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
/* the map's background as the game lays it under a level: covering the stage from its top left */
.btv-state-picture { position: absolute; inset: 0; background: left top / cover no-repeat; }
.btv-state-picture[data-dimmed='true'] { opacity: 0.45; }
.btv-state > :not(.btv-state-picture, .btv-start) { position: relative; }
/* over the map, so its words are outlined */
.btv-state-line, .btv-lineup-about, .btv-lineup-name, .btv-lineup-legend {
  color: rgba(255, 255, 255, 0.95); paint-order: stroke fill; -webkit-text-stroke: 3px rgba(8, 9, 11, 0.9);
}
.btv-state-line {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px 14px; font-size: 16px;
  font-weight: 600;
}
.btv-state-line .btv-button { -webkit-text-stroke: 0; }
/* a passing line stands under who plays without moving them, and one the start button's rim shows is for a screen
   reader alone */
.btv-state > .btv-state-line[data-late='true'] { position: absolute; top: calc(50% + 78px); }
.btv-state > .btv-state-line[data-shown='false'] { opacity: 0; }
/* a wait that is usually over within a moment says nothing until it isn't */
.btv-state-line[data-late='true'], .btv-note[data-late='true'], .btv-bar-note[data-late='true'] {
  animation: btv-late 0s 700ms both;
}
/* under the play button the match already looks ready to go, so it takes longer to need words */
.btv-start ~ .btv-state-line[data-late='true'] { animation-delay: 2s; }
@keyframes btv-late { from { visibility: hidden; } to { visibility: visible; } }
.btv-lineup { display: flex; flex-direction: column; align-items: center; gap: 16px; max-width: 100%; }
.btv-lineup-about { margin: 0; font-weight: 500; }
.btv-lineup-sides { display: flex; flex-wrap: wrap; justify-content: center; gap: 16px 72px; max-width: 100%; }
.btv-lineup-side { list-style: none; margin: 0; padding: 0; display: flex; gap: clamp(4px, 2.4cqw, 22px); min-width: 0; }
.btv-lineup-player {
  display: flex; flex-direction: column; align-items: center; gap: 9px; flex: 0 1 92px; min-width: 64px;
}
/* two sides leave the middle to the start button, which stays there as the match opens, with the portraits level with
   it: the room above them is as high as their names */
.btv-lineup[data-facing='true'] { --btv-lineup-names: 27px; position: relative; width: 100%; }
.btv-lineup[data-facing='true'] .btv-lineup-about { position: absolute; bottom: calc(100% - var(--btv-lineup-names) + 16px); }
.btv-lineup[data-facing='true'] .btv-lineup-sides {
  flex-wrap: nowrap; gap: clamp(72px, 14cqw, 128px); width: 100%; padding-top: var(--btv-lineup-names);
}
.btv-lineup[data-facing='true'] .btv-lineup-side { flex: 1 1 0; }
.btv-lineup[data-facing='true'] .btv-lineup-side:first-child { justify-content: flex-end; }
/* the tile a player is drawn as on the level until their art is there */
.btv-lineup-tile {
  flex: none; width: 64px; height: 64px; border-radius: 24%; overflow: hidden; background: #17191d;
  box-shadow: 0 0 0 3px var(--btv-player), 0 0 0 4.5px rgba(8, 9, 11, 0.9);
}
.btv-lineup-portrait { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
.btv-lineup-name {
  max-width: 100%; font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.btv-lineup-legend { font-size: 12px; margin-top: -6px; }
/* a replay that never plays needs no room for a match */
.btv-stage[data-compact='true'] { min-height: 196px; }
/* over the level's art, so it is outlined */
.btv-note {
  position: absolute; left: 12px; top: 10px; max-width: calc(100% - 24px); display: flex; flex-wrap: wrap;
  align-items: center; gap: 2px 10px; color: rgba(255, 255, 255, 0.92); font-size: 13px; font-weight: 600;
  paint-order: stroke fill; -webkit-text-stroke: 3px rgba(8, 9, 11, 0.9); pointer-events: none;
}
.btv-note-share { font-variant-numeric: tabular-nums; }
.btv-note .btv-button { -webkit-text-stroke: 0; pointer-events: auto; }
/* for screen readers alone */
.btv-said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* the game's HUD. one em is a portrait, which follows the stage's width */
.btv-hud {
  position: absolute; inset: 0 0 auto; padding: 0.2em 0.4em; box-sizing: border-box; pointer-events: none;
  font-size: max(24px, 3.67cqw); font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1;
  /* the KO in the middle, or left of it where the players leave no room */
  display: grid; grid-template-columns: minmax(0, 1fr) fit-content(100%) minmax(max-content, 1fr); column-gap: 0.4em;
}
.btv-hud-rows { grid-area: 1 / 3; justify-self: end; display: flex; flex-direction: column; align-items: end; gap: 0.12em; }
.btv-hud-players { display: flex; gap: 0.3em; margin: 0; padding: 0; list-style: none; }
/* the second row stands half a portrait to the left, as the second team in the game */
.btv-hud-players + .btv-hud-players { margin-right: 0.6em; }
/* every name and number lies over every head, however wide its hat */
.btv-hud-rows, .btv-ko { isolation: isolate; }
.btv-hud-name, .btv-hud-stocks, .btv-hud-damage, .btv-hud-loss, .btv-ko-word { z-index: 1; }
.btv-hud-player { display: flex; flex-direction: column; align-items: center; gap: 0.07em; }
.btv-hud-face { position: relative; display: block; width: 1em; height: 1em; }
.btv-hud-portrait {
  display: block; width: 1em; height: 1em; box-sizing: border-box; overflow: hidden;
  border: 0.05em solid var(--btv-player); border-radius: 50%;
  background: color-mix(in srgb, var(--btv-player) 45%, #17191d);
}
.btv-hud-portrait img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
/* a head from the match's art stands out over its disc, and the ring stays behind it */
.btv-hud-portrait[data-head] {
  position: relative; overflow: visible; border: 0; box-shadow: inset 0 0 0 0.05em var(--btv-player);
}
.btv-hud-portrait[data-head] img { position: absolute; max-width: none; object-fit: fill; }
.btv-hud-arc {
  position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; fill: none; stroke-linecap: round;
}
.btv-hud-arc-edge { stroke: rgba(8, 9, 11, 0.9); stroke-width: 17; }
.btv-hud-arc-fill { stroke-width: 11; }
.btv-hud-name, .btv-hud-stocks, .btv-hud-damage {
  color: #fff; paint-order: stroke fill; -webkit-text-stroke: 0.22em rgba(8, 9, 11, 0.9);
}
/* white in the thin teal the name over the player has */
.btv-hud-name {
  position: relative; color: #ecfefe; font-size: max(9px, 0.27em); font-weight: 700;
  letter-spacing: 0.04em; -webkit-text-stroke: 0.2em #20707f;
}
.btv-hud-stocks { position: absolute; left: -8%; bottom: -3%; font-size: max(10px, 0.36em); font-style: italic; }
.btv-hud-damage { position: absolute; right: -16%; top: 14%; font-size: max(10px, 0.34em); font-style: italic; }
.btv-hud-loss {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 0.72em;
}
.btv-hud-loss, .btv-ko-word {
  color: #f0141e; font-style: italic; paint-order: stroke fill; -webkit-text-stroke: 0.14em rgba(70, 0, 6, 0.95);
}
/* larger than the corner, as in the game */
.btv-ko {
  grid-area: 1 / 2; align-self: start; display: flex; align-items: end; gap: 0.16em; font-size: 1.25em;
}
/* the game sets a head a little lower here than in the corner */
.btv-ko .btv-hud-portrait[data-head] img { transform: translate(-0.023em, 0.063em); }
/* its slant leans it to the right, so it stands a little to the left to sit in the middle */
.btv-ko-word { flex: none; margin: 0 0.06em 0.5em -0.06em; font-size: 0.5em; transform: rotate(-8deg); }
/* the one knocked out stands back, in the ring of their own colour */
.btv-ko [data-face='ko'] img { filter: grayscale(1) brightness(0.85); }
/* its coming and going is set from the step, so someone who asked for less motion gets none here */
@media (prefers-reduced-motion: reduce) {
  .btv-ko { opacity: 1 !important; }
  .btv-ko-word { scale: 1 !important; }
}
.btv-start {
  position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px 0 0 -28px; padding: 0;
  display: flex; align-items: center; justify-content: center; border: 0; border-radius: 50%;
  background: var(--btv-surface); color: var(--btv-text); cursor: pointer;
}
.btv-start .btv-icon { width: 22px; height: 22px; margin-left: 3px; }
/* its rim fills while the match's art loads, and turns while nobody knows how long that takes */
.btv-start-rim { position: absolute; inset: 0; transform: rotate(-90deg); transition: opacity 240ms ease-out; }
.btv-start-rim[data-shown='false'] { opacity: 0; }
.btv-start-arc { stroke-dasharray: 100; transition: stroke-dashoffset 900ms cubic-bezier(0.25, 0.6, 0.35, 1); }
@starting-style { .btv-start-arc { stroke-dashoffset: 100; } }
.btv-start-rim[data-shown='false'] .btv-start-arc { transition-duration: 160ms; }
.btv-start-rim[data-turning='true'] { animation: btv-turn 1400ms linear infinite; }
@keyframes btv-turn { from { transform: rotate(-90deg); } to { transform: rotate(270deg); } }
.btv-start .btv-icon, .btv-start { transition: opacity 180ms ease-out; }
.btv-start[data-pressed='true'] .btv-icon { opacity: 0.35; }
.btv-start[data-leaving='true'] { opacity: 0; pointer-events: none; }
/* over the canvas, which may draw what is there so far, and out of the way of its presses */
.btv-closed {
  position: absolute; inset: 0; background: var(--btv-background); pointer-events: none;
  transition: opacity 260ms ease-out;
}
.btv-closed[data-leaving='true'] { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .btv-start-arc, .btv-closed { transition: none; }
  .btv-start-rim[data-turning='true'] { animation: none; }
}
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
  appearance: none; height: 2.5em; min-width: 2.5em; box-sizing: border-box; border: 0; background: transparent;
  color: var(--btv-muted); font: inherit; border-radius: 6px; padding: 0 10px; cursor: pointer;
  transition: color 150ms, background-color 150ms;
}
.btv-button:hover, .btv-button[aria-expanded='true'] { background: var(--btv-control-hover); color: var(--btv-text); }
.btv-button:is(:disabled, [aria-disabled='true']) { cursor: default; color: var(--btv-muted); opacity: 0.5; }
.btv-button:is(:disabled, [aria-disabled='true']):hover { background: transparent; }
.btv-button:focus-visible, .btv-track:focus-visible, .btv-choice:focus-visible, .btv-view-all:focus-visible {
  outline: 2px solid var(--btv-focus); outline-offset: 1px;
}
.btv-icon-button, .btv-menu-button { padding: 0; display: inline-flex; align-items: center; justify-content: center; }
.btv-skips { display: flex; gap: 2px; margin-left: -6px; }
.btv-play, .btv:fullscreen .btv-play:not(:hover) { color: var(--btv-text); }
/* the one thing to press where something failed: the page's raised button */
.btv-raised {
  flex: none; height: 2.25em; padding: 0 12px; white-space: nowrap; background: var(--btv-control-hover);
  color: var(--btv-text); font-weight: 600;
}
.btv-raised:hover { background: color-mix(in srgb, var(--btv-text) 16%, transparent); }
.btv-bar-note { display: flex; align-items: center; gap: 10px; min-width: 0; }
.btv-bar-note-copy { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.btv-icon { width: 1.35em; height: 1.35em; display: block; }
/* as wide as its longest speed, so the track beside it keeps its length */
.btv-speed .btv-menu-button { min-width: 4.1em; padding: 0 0.6em; font-weight: 600; font-variant-numeric: tabular-nums; }
.btv-save .btv-menu-button { padding: 0 0.6em; font-weight: 600; }
.btv-time { font-variant-numeric: tabular-nums; white-space: nowrap; margin-right: 8px; }
.btv-time-total { color: var(--btv-muted); }
.btv-track {
  position: relative; flex: 1 1 auto; min-width: 60px; height: 24px; display: flex; align-items: center;
  cursor: pointer; touch-action: none; outline-offset: 1px; border-radius: 2px;
}
.btv-track-idle { cursor: default; }
.btv-seek { position: relative; flex: 1 1 auto; min-width: 60px; display: flex; }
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
/* while a clip is picked the line is wider than its room, and what stands out of it is cut off left and right */
.btv-seek-strip {
  position: relative; flex: none; display: flex; width: 100%;
}
.btv-seek[data-zoomed='true'] { padding: 0 14px; overflow-x: clip; }
@media (prefers-reduced-motion: no-preference) {
  .btv-seek[data-zoomed='true']:not([data-held='true']) .btv-seek-strip {
    transition: width 180ms ease-out, margin-left 180ms ease-out;
  }
}
.btv-stretch-layer {
  position: absolute; left: 0; right: 0; top: 50%; height: 28px; margin-top: -14px; z-index: 1; pointer-events: none;
}
/* the match left out of the video */
.btv-stretch-off {
  position: absolute; top: 0; bottom: 0; background: color-mix(in srgb, var(--btv-background) 70%, transparent);
}
.btv-stretch {
  position: absolute; top: 0; bottom: 0; box-sizing: border-box; border: solid var(--btv-text); border-width: 2px 0;
  overflow: hidden; pointer-events: auto; cursor: grab; touch-action: none;
}
.btv-stretch:active { cursor: grabbing; }
.btv-stretch[data-made='true'] { border-width: 2px; border-radius: 4px; pointer-events: none; }
.btv-stretch-done { display: block; height: 100%; background: color-mix(in srgb, var(--btv-text) 30%, transparent); }
.btv-stretch-end {
  position: absolute; top: -2px; bottom: -2px; width: 12px; background: var(--btv-text); cursor: ew-resize;
  touch-action: none; pointer-events: auto;
}
.btv-stretch-end[data-end='fromStep'] { margin-left: -12px; border-radius: 6px 0 0 6px; }
.btv-stretch-end[data-end='toStep'] { border-radius: 0 6px 6px 0; }
/* wide enough for a finger */
.btv-stretch-end::before { content: ''; position: absolute; inset: -4px -8px; }
.btv-stretch-end::after {
  content: ''; position: absolute; left: 5px; top: 50%; width: 2px; height: 12px; margin-top: -6px; border-radius: 1px;
  background: color-mix(in srgb, var(--btv-background) 60%, transparent);
}
:is(.btv-stretch, .btv-stretch-end):focus-visible { outline: 2px solid var(--btv-focus); outline-offset: 2px; }
.btv-save .btv-menu-panel { gap: 4px; padding: 8px; width: 25em; max-width: calc(100cqw - 64px); box-sizing: border-box; }
.btv-save .btv-menu-panel:not(:has(.btv-save-videos)) { width: 16em; padding: 4px; }
.btv-save-videos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.btv-choice.btv-save-video { padding: 0; min-width: 0; overflow: hidden; }
.btv-save-video .btv-save-choice { padding: 6px; }
.btv-save-picture { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 4px; background: var(--btv-line); }
.btv-save-choice { display: flex; align-items: center; justify-content: space-between; gap: 8px; text-decoration: none; }
.btv-choice.btv-save-row { width: 100%; padding: 0 6px; }
/* what is about the moment stands under the clip, and what is about the whole match under the match */
.btv-save-rows { display: grid; }
.btv-save-videos + .btv-save-rows { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.btv-save-videos + .btv-save-rows > :only-child { grid-column: 1 / -1; }
.btv-save-about { color: var(--btv-muted); font-weight: 400; }
.btv-save-line { flex: none; font-variant-numeric: tabular-nums; }
/* as wide as its longest copy, so the clip beside it stays put when it says something else */
.btv-save-line[data-part='clip'] { min-width: 16.5em; justify-content: flex-end; }
/* picking a clip takes the whole bar */
.btv-controls:has(.btv-save-line[data-part='clip']) .btv-bar-end { display: none; }
.btv-menu { position: relative; }
.btv-menu-panel {
  position: absolute; right: 0; bottom: calc(100% + 6px); z-index: 1; padding: 8px; display: flex;
  flex-direction: column; box-sizing: border-box; background: var(--btv-control); border: 1px solid var(--btv-line);
  border-radius: 8px; box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.3), 0 8px 10px -6px rgb(0 0 0 / 0.3);
}
.btv-speed .btv-menu-panel { padding: 4px; }
/* no taller than the stage, or the screen, so nothing of it lies outside the viewer. it scrolls where it has more */
.btv-view .btv-menu-panel {
  width: min(44em, 100cqw - 16px); max-height: max(200px, min(100cqw / var(--btv-shape) - 12px, 85vh)); overflow-y: auto; gap: 14px;
  padding: 14px; scrollbar-width: thin; overscroll-behavior: contain;
}
.btv:fullscreen .btv-menu-panel { max-height: calc(100vh - var(--btv-reserved) + 40px); overflow-y: auto; }
.btv-view-section { display: grid; grid-template-columns: 6.6em minmax(0, 1fr); column-gap: 10px; }
.btv-view-title {
  display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding-top: 2px; font-weight: 600;
}
.btv-view-all {
  appearance: none; padding: 2px 8px; margin-left: -8px; border: 0; border-radius: 4px; background: transparent;
  color: var(--btv-muted); font: inherit; font-weight: 500; cursor: pointer;
}
.btv-view-all:hover { background: var(--btv-control-hover); color: var(--btv-text); }
.btv-tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px 8px; }
.btv-tile { position: relative; min-width: 0; }
.btv-tile-picture {
  position: relative; display: block; overflow: hidden; border-radius: 5px; background: var(--btv-line);
  outline: 2px solid transparent; outline-offset: 1px;
  transition: outline-color 120ms ease-out, transform 120ms ease-out;
}
.btv-tile-picture > .btv-save-picture { opacity: 0.8; transition: opacity 120ms; }
.btv-tile-picture > :not(.btv-save-picture) { opacity: 0.7; transition: opacity 120ms; }
.btv-tile:hover .btv-tile-picture > * { opacity: 1; }
.btv-tile:has(input:checked, [aria-pressed='true']) .btv-tile-picture { outline-color: var(--btv-accent); }
.btv-tile:has(input:checked, [aria-pressed='true']) .btv-tile-picture > * { opacity: 1; }
.btv-tile:active .btv-tile-picture { transform: scale(0.97); }
.btv-tile-name {
  appearance: none; display: block; width: 100%; box-sizing: border-box; padding: 5px 0 0; border: 0;
  background: transparent; color: var(--btv-muted); font: inherit; font-size: 12px; font-weight: 500; line-height: 1.25;
  text-align: left; cursor: pointer; transition: color 120ms;
}
/* the whole tile is pressed */
.btv-tile-name::after { content: ''; position: absolute; inset: 0; }
.btv-tile-name input { position: absolute; opacity: 0; pointer-events: none; }
.btv-tile:hover .btv-tile-name, .btv-tile:has(input:checked, [aria-pressed='true']) .btv-tile-name { color: var(--btv-text); }
.btv-tile:has(:focus-visible) { outline: 2px solid var(--btv-focus); outline-offset: 4px; border-radius: 4px; }
.btv-tile .btv-tile-name:focus-visible { outline: none; }
/* what lies over the stage lies over its picture, as large as the picture lets it */
.btv-tile .btv-hud-rows, .btv-tile .btv-ko {
  position: absolute; inset: 0; align-self: stretch; display: flex; flex-direction: row; align-items: center;
  justify-content: center; font-size: 27px; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1;
}
.btv-tile .btv-hud-rows { gap: 0.25em; }
.btv-tile .btv-hud-players { gap: 0.3em; margin-right: 0.5em; }
.btv-tile .btv-hud-players + .btv-hud-players { margin-right: 0; }
.btv-tile .btv-hud-name { display: none; }
.btv-tile .btv-ko { font-size: 30px; }
.btv-tile .btv-inputs { inset: auto 0 0; padding: 3px; }
.btv-tile .btv-input-player { padding: 3px; }
.btv-tile .btv-input-head { display: none; }
.btv-tile .btv-keys { margin: 0; gap: 2px; }
.btv-tile .btv-key { padding: 1px 4px; font-size: 10px; }
.btv-view-speed, .btv-view-sound { display: none; }
.btv-sound .btv-menu-panel { width: 19em; }
.btv-sound-bars { display: grid; gap: 6px; }
.btv-sound-row { display: flex; align-items: center; gap: 6px; }
.btv-sound-row .btv-button.btv-icon-button.btv-button { flex: none; height: 36px; color: var(--btv-text); }
.btv-sound-bar {
  position: relative; flex: 1; min-width: 0; height: 36px; overflow: hidden; border-radius: 6px; cursor: ew-resize;
  touch-action: pan-y; user-select: none;
  background: color-mix(in srgb, var(--btv-text) 5%, transparent);
}
/* as far as the volume goes, and in it as far as the sound does */
.btv-sound-bar::before, .btv-sound-bar::after { content: ''; position: absolute; inset: 0 auto 0 0; }
.btv-sound-bar::before { width: var(--btv-fill); background: color-mix(in srgb, var(--btv-accent) 16%, transparent); }
.btv-sound-bar::after {
  width: calc(var(--btv-fill) * var(--btv-level)); background: color-mix(in srgb, var(--btv-accent) 18%, transparent);
  transition: width 60ms linear;
}
@media (prefers-reduced-motion: reduce) {
  .btv-sound-bar::after { transition: none; }
  .btv-tile:active .btv-tile-picture { transform: none; }
}
.btv-sound-name {
  position: absolute; inset: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between;
  padding: 0 12px; font-weight: 600; font-variant-numeric: tabular-nums; pointer-events: none;
}
.btv-sound-bar input {
  appearance: none; position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0;
  pointer-events: none;
}
.btv-sound-bar:has(:focus-visible) { outline: 2px solid var(--btv-focus); outline-offset: 1px; }
.btv-choices { display: flex; }
.btv-speed .btv-choices { flex-direction: column; min-width: 5.5em; }
.btv-choice {
  appearance: none; min-height: 2.3em; box-sizing: border-box; padding: 0 8px; border: 0; border-radius: 4px;
  background: transparent; color: var(--btv-muted); font: inherit; font-weight: 500; font-variant-numeric: tabular-nums;
  text-align: left; white-space: nowrap; cursor: pointer; transition: color 150ms, background-color 150ms;
}
.btv-choice:hover { background: color-mix(in srgb, var(--btv-text) 6%, transparent); color: var(--btv-text); }
.btv-choice[aria-pressed='true'] { background: color-mix(in srgb, var(--btv-text) 14%, transparent); color: var(--btv-text); }
/* a clip is picked on the seek line, which gets a row of its own where the bar would leave it too short to do that on.
   it keeps it until the clip is saved, so nothing moves meanwhile */
@container (max-width: 900px) {
  .btv-controls:has(.btv-seek):has(.btv-save-line[data-part='clip']) {
    flex-wrap: wrap; height: auto; padding-bottom: 6px;
  }
  .btv-controls:has(.btv-save-line[data-part='clip']) .btv-seek {
    display: flex; order: -1; flex: 1 0 100%; margin: 12px 0 4px; padding: 0 20px; box-sizing: border-box;
  }
  .btv-controls:has(.btv-seek) .btv-save-line[data-part='clip'] { margin-left: auto; }
}
@container (max-width: 560px) {
  .btv-bar-note { gap: 6px; }
  .btv-bar-note .btv-raised { padding: 0 8px; }
  /* a line with something to press needs the bar's width more than the track does, for as long as it shows */
  .btv-controls:not(:has(.btv-save-line[data-part='clip'])):has(.btv-bar-note .btv-raised) :is(.btv-seek:where(:not(.btv-seek-page)), .btv-track-idle) {
    display: none;
  }
  .btv-controls:has(.btv-bar-note .btv-raised) .btv-bar-end { margin-left: auto; }
  .btv-state { gap: 10px; padding: 8px; }
  .btv-state-line { font-size: 14px; }
  .btv-lineup { gap: 8px; }
  .btv-lineup-sides { gap: 8px 28px; }
  .btv-lineup-player { gap: 6px; flex-basis: 62px; min-width: 42px; }
  .btv-lineup[data-facing='true'] { --btv-lineup-names: 22px; }
  .btv-state > .btv-state-line[data-late='true'] { top: calc(50% + 56px); }
  .btv-lineup-tile { width: 42px; height: 42px; }
  .btv-lineup-name { font-size: 12px; }
  .btv-stage[data-compact='true'] { min-height: 150px; }
  .btv-note { left: 8px; top: 6px; font-size: 11px; }
  /* a small stage has room for one row: the names stand over the players too, and the arc's colour tells the damage */
  .btv-hud { font-size: 18px; padding: 5px 6px; }
  .btv-hud-rows { flex-direction: row; gap: 12px; }
  .btv-hud-players { gap: 7px; }
  .btv-hud-players + .btv-hud-players { margin-right: 0; }
  .btv-hud-name, .btv-hud-damage { display: none; }
  .btv-hud-arc-edge { stroke-width: 26; }
  .btv-hud-arc-fill { stroke-width: 17; }
  .btv-hud-stocks { left: -22%; bottom: -12%; }
  /* points have up to three digits, which would cover the face. eight players then need their two rows, as one has no
     room left for the KO line */
  .btv-hud-rows[data-points='true'] { flex-direction: column; gap: 5px; }
  .btv-hud-rows[data-points='true'] .btv-hud-players { gap: 25px; }
  .btv-hud-rows[data-points='true'] .btv-hud-stocks { left: auto; right: 82%; bottom: 14%; }
  .btv-ko { font-size: 24px; }
  .btv-controls { gap: 4px; padding: 0 4px; }
  .btv-time { margin-right: 4px; }
  .btv-time-total, .btv-speed { display: none; }
  .btv-skips { margin-left: 0; }
  .btv-skips .btv-button { width: min(44px, 11.5cqw); height: 48px; }
  .btv-controls > .btv-play, .btv-bar-end .btv-button:is(.btv-icon-button, .btv-menu-button) { min-width: min(44px, 11.5cqw); height: 44px; }
  /* those lines need the room */
  .btv-controls:has(.btv-bar-note, .btv-save-line) .btv-skips { display: none; }
  .btv-bar-end { margin-left: 0; }
  /* the page's own line is the stage's bottom edge, as the bar has no room for one. picking a clip needs a row */
  .btv-controls:has(.btv-seek-page) .btv-bar-end { margin-left: auto; }
  .btv-controls:not(:has(.btv-save-line[data-part='clip'])) .btv-seek-page {
    position: absolute; left: 0; right: 0; z-index: 1; align-self: flex-start; margin-top: -14px;
  }
  /* what stands in the bar is pressed before the line that hangs into it */
  .btv-controls:has(.btv-seek-page) > :not(.btv-seek-page) { z-index: 2; }
  /* but not where the marks of that line are: a press on the upper edge of the bar is the line's */
  .btv-controls:has(.btv-seek-page) :is(.btv-skips, .btv-bar-end, .btv-menu) { pointer-events: none; }
  .btv-controls:has(.btv-seek-page) :is(.btv-skips, .btv-bar-end, .btv-menu) > :not(.btv-menu) { pointer-events: auto; }
  .btv-controls:has(.btv-seek-page) :is(.btv-play, .btv-menu > .btv-button, .btv-bar-end > .btv-button):not(:focus-visible) { clip-path: inset(8px 0 0 round 6px); }
  .btv-controls:has(.btv-seek-page) .btv-skips > .btv-button:not(:focus-visible) { clip-path: inset(10px 0 0 round 6px); }
  .btv-view-speed { display: grid; }
  /* the viewer's own seek line leaves the bar no room for the sound's button */
  .btv-controls:not(:has(.btv-seek-page)) .btv-sound { display: none; }
  .btv-controls:not(:has(.btv-seek-page)) .btv-view-sound { display: grid; }
  /* a title over its tiles, as there is no room beside them */
  .btv-view-section { grid-template-columns: minmax(0, 1fr); row-gap: 6px; }
  .btv-view-title { flex-direction: row; align-items: center; justify-content: space-between; padding: 0; }
  .btv-view-speed .btv-choices { justify-content: space-between; margin: 0 -6px; }
  .btv-view-speed .btv-choice { min-height: 36px; padding: 0 9px; }
  .btv-view .btv-menu-panel { gap: 10px; padding: 10px; }
  .btv-view-speed .btv-view-title { display: none; }
  .btv-tiles { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .btv-tile-name { font-size: 11px; }
  .btv-inputs { gap: 4px; padding: 4px; font-size: 11px; }
  .btv-input-player { padding: 3px 5px; }
  .btv-input-head { gap: 5px; }
  /* inside the frame, over the stage, so a host page that clips the viewer still shows all of it */
  .btv-menu { position: static; }
  .btv-save .btv-menu-panel:has(.btv-save-videos) { right: 8px; bottom: 56px; width: 21.5em; max-width: calc(100% - 16px); }
  .btv-view .btv-menu-panel { left: 8px; right: 8px; bottom: 56px; width: auto; max-height: calc(100% - 64px); }
  .btv-sound .btv-menu-panel { right: 8px; bottom: 56px; }
  .btv:fullscreen :is(.btv-view, .btv-sound) .btv-menu-panel { bottom: calc(100% - 48px); }
  /* one short row, which fits right over its button */
  .btv-save:not(:has(.btv-save-videos)) { position: relative; }
}
/* too narrow for the line in one row: it takes two instead of being cut, and the time makes room for a button */
@container (max-width: 400px) {
  .btv-controls:has(.btv-save-line) :is(.btv-seek, .btv-track) { min-width: 0; }
  .btv-bar-note-copy { white-space: normal; line-height: 1.15; }
  .btv-controls:has(.btv-bar-note .btv-raised) .btv-time, .btv-controls:has(.btv-save-line) .btv-time { display: none; }
  /* the sound's button and a match past ten minutes both fit */
  .btv-controls:has(.btv-seek-page) { gap: 2px; padding: 0 2px; }
  .btv-controls:has(.btv-seek-page) .btv-time { margin-right: 0; }
}
/* nor does a page's own line on the smallest phones */
@container (max-width: 340px) {
  .btv-controls .btv-sound { display: none; }
  .btv-controls .btv-view-sound { display: grid; }
}
`)
