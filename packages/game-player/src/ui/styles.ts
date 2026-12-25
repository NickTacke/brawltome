// scoped by the btg- prefix. a site gives it other colours through the --btg- custom properties, on the player or any
// parent
export const PLAYER_CSS = `
.btg { margin: 0; color: var(--btg-text, #e8e9ec); font-size: 15px; line-height: 22px; }
.btg-picture { position: relative; display: block; width: 100%; padding: 0; border: 0; border-radius: var(--btg-radius, 8px); background: var(--btg-background, #0f1012); font: inherit; color: inherit; cursor: pointer; }
.btg-picture:focus-visible, .btg[data-state='loading'] .btg-picture, .btg[data-state='playing'] .btg-picture { outline: 2px solid var(--btg-accent, #8ab4f8); outline-offset: 2px; }
.btg-picture canvas { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: inherit; }
.btg-said { position: absolute; inset: 7% 0 auto; text-align: center; font-size: 28px; line-height: 34px; font-weight: 700; font-variant-numeric: tabular-nums; -webkit-text-stroke: 5px #0f1012; paint-order: stroke fill; pointer-events: none; }
.btg-verdict[data-kind='landed'] { color: var(--btg-good, #34d399); }
.btg-verdict[data-kind='dropped'] { color: var(--btg-bad, #f87171); }
.btg-loading { position: absolute; inset: 0; border-radius: inherit; background: rgb(15 16 18 / 50%); opacity: 0; transition: opacity 150ms ease-out; pointer-events: none; }
.btg[data-state='loading'] .btg-loading { opacity: 1; }
.btg-loading .btg-said { opacity: 0; }
.btg[data-state='loading'] .btg-loading .btg-said { opacity: 1; transition: opacity 150ms ease-out 300ms; }
.btg-bar { display: block; width: min(240px, 50%); height: 4px; margin: 12px auto 0; border-radius: 2px; overflow: hidden; background: rgb(255 255 255 / 30%); }
.btg-bar span { display: block; height: 100%; background: currentColor; transform-origin: left; }
.btg-cue { opacity: 0; animation: btg-cue 1500ms ease-out; }
.btg[data-state='playing'] .btg-input:first-child kbd { animation: btg-first 1500ms ease-out; }
@keyframes btg-cue { 0%, 70% { opacity: 1; } 100% { opacity: 0; } }
@keyframes btg-first { 0%, 70% { background: var(--btg-text, #e8e9ec); color: var(--btg-background, #0f1012); } }
.btg-caption { display: grid; grid-template-columns: 1fr auto; gap: 4px 16px; margin-top: 10px; align-content: start; }
.btg-caption:has(.btg-inputs) { min-height: 58px; }
.btg-inputs { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px 20px; min-height: 28px; }
.btg-input { display: inline-flex; align-items: center; gap: 5px; }
.btg-input kbd { padding: 2px 9px; border-radius: 5px; background: var(--btg-control, #2a2d33); font: inherit; }
.btg-input[data-on] kbd { background: var(--btg-text, #e8e9ec); color: var(--btg-background, #0f1012); }
.btg-input span { margin-left: 4px; }
.btg-note { color: var(--btg-muted, #9a9ea8); }
@media (pointer: coarse) {
  .btg-picture { cursor: default; }
  .btg-input kbd, .btg-note[role='status'] { display: none; }
  .btg-input[data-on] { color: var(--btg-good, #34d399); }
}
`
