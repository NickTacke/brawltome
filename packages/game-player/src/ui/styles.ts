// scoped by the btg- prefix. a site gives it other colours through the --btg- custom properties, on the player or any
// parent
export const PLAYER_CSS = `
.btg { margin: 0; color: var(--btg-text, #e8e9ec); font-size: 15px; line-height: 22px; }
.btg-picture { position: relative; display: block; width: 100%; padding: 0; border: 0; border-radius: var(--btg-radius, 8px); background: var(--btg-background, #0f1012); font: inherit; color: inherit; cursor: pointer; }
.btg-picture:focus-visible, .btg[data-state='loading'] .btg-picture, .btg[data-state='playing'] .btg-picture { outline: 2px solid var(--btg-accent, #8ab4f8); outline-offset: 2px; }
.btg-picture canvas { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: inherit; }
.btg-verdict { position: absolute; inset: 7% 0 auto; text-align: center; font-size: 28px; line-height: 34px; font-weight: 700; -webkit-text-stroke: 5px #0f1012; paint-order: stroke fill; pointer-events: none; }
.btg-verdict[data-kind='landed'] { color: var(--btg-good, #34d399); }
.btg-verdict[data-kind='dropped'] { color: var(--btg-bad, #f87171); }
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
