// scoped by the btg- prefix. a site gives it other colours through the --btg- custom properties, on the player or any
// parent
export const PLAYER_CSS = `
.btg { position: relative; margin: 0; color: var(--btg-text, #e8e9ec); font-size: 15px; line-height: 22px; }
.btg-picture { position: relative; container-type: inline-size; display: block; width: 100%; padding: 0; border: 0; border-radius: var(--btg-radius, 8px); background: var(--btg-background, #0f1012); font: inherit; color: inherit; cursor: pointer; }
.btg-picture:focus-visible { outline: 2px solid var(--btg-accent, #8ab4f8); outline-offset: 2px; }
.btg-picture canvas { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: inherit; background-size: cover; }
.btg-picture::after { content: ''; position: absolute; inset: 0; border-radius: inherit; background: rgb(15 16 18 / 30%); opacity: 0; transition: opacity 300ms ease-out; pointer-events: none; }
.btg[data-state='loading'] .btg-picture::after { opacity: 1; transition-duration: 150ms; }
.btg-mark { position: absolute; z-index: 1; left: 50%; top: 50%; width: clamp(44px, 3.9cqw, 64px); aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; background: rgb(15 16 18 / 78%); color: var(--btg-text, #e8e9ec); opacity: 0; transition: opacity 140ms ease-out, transform 140ms ease-out; pointer-events: none; }
.btg-mark svg { position: absolute; transition: opacity 140ms ease-out; }
.btg-mark-play { left: 31.8%; top: 29.5%; width: 41%; height: 41%; }
.btg-mark-ring { inset: 0; width: 100%; height: 100%; opacity: 0; }
.btg-mark-arc { transform: rotate(-90deg); transform-origin: center; stroke-linecap: butt; stroke-dasharray: 100; }
.btg[data-state='loading'] .btg-mark { opacity: 1; }
.btg:is([data-state='loading'], [data-state='playing']) .btg-mark-play { opacity: 0; }
.btg:is([data-state='loading'], [data-state='playing']) .btg-mark-ring { opacity: 1; }
.btg:is([data-state='loading'], [data-state='playing']) .btg-mark-arc { transition: stroke-dashoffset 300ms linear; }
.btg:is([data-state='loading'], [data-state='playing']) .btg-mark-arc[data-last='true'] { transition: stroke-dashoffset 500ms ease-out; }
.btg:is([data-state='watching'], [data-state='failed']) .btg-picture:focus-visible .btg-mark { opacity: 1; }
.btg:is([data-state='watching'], [data-state='failed']) .btg-picture:active .btg-mark { transform: scale(0.94); }
@media (hover: hover) {
  .btg:is([data-state='watching'], [data-state='failed']) .btg-picture:hover .btg-mark { opacity: 1; }
}
.btg-caption { display: grid; grid-template-columns: 1fr auto; gap: 0.27em 1.07em; margin-top: 0.67em; align-content: start; }
.btg-caption:has(.btg-inputs) { min-height: 3.87em; }
.btg-inputs { grid-area: 1 / 1; display: flex; flex-wrap: wrap; gap: 0.4em 1.33em; min-height: 1.87em; }
.btg-input { display: inline-flex; align-items: center; gap: 0.33em; }
.btg-input kbd { padding: 0.13em 0.6em; border-radius: 0.33em; background: var(--btg-control, #2a2d33); font: inherit; }
.btg-input[data-on] kbd { background: var(--btg-text, #e8e9ec); color: var(--btg-background, #0f1012); }
.btg-input span { margin-left: 0.27em; }
.btg-verdict { grid-area: 2 / 1 / auto / -1; min-height: 1.4em; color: var(--btg-muted, #9a9ea8); transition: opacity 200ms ease-out; }
.btg-verdict[data-kind] { color: var(--btg-text, #e8e9ec); font-weight: 700; }
.btg-verdict[data-kind='landed'] { color: var(--btg-good, #34d399); }
.btg-verdict[data-kind='dropped'] { color: var(--btg-bad, #f87171); }
.btg-verdict[data-old='true'] { opacity: 0.6; }
.btg-touch { display: none; }
.btg-aside { grid-area: 1 / 2; align-self: start; padding: 0.2em 0; color: var(--btg-muted, #9a9ea8); }
.btg-heard { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (pointer: coarse) {
  .btg-picture { cursor: default; }
  .btg-click { display: none; }
  .btg-touch { display: inline; }
  .btg-mark, .btg-input kbd { display: none; }
  .btg-input span { margin-left: 0; }
  .btg-caption:has(.btg-inputs) { min-height: 0; }
  .btg-input[data-on] { color: var(--btg-good, #34d399); }
}
`
