// only the viewer's page carries these
export const playerStyles = `
main .player-lead p { max-width: none; margin: 0; font-size: var(--text-subheading); color: var(--soft); }

.player { display: grid; gap: var(--space-16) var(--space-24); margin-top: var(--space-24); }
.player-stage { position: relative; min-width: 0; }

/* the size of the viewer it stands in for: a 16:9 stage over a 48px bar */
.player-poster { display: block; width: 100%; background: #0f1012; border-radius: var(--radius-control); overflow: hidden; text-align: left; }
.btv + .player-poster { position: absolute; inset: 0; z-index: 2; }
main .player-poster img { width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; object-position: top; border-radius: 0; }
.player-poster-bar { display: flex; align-items: center; gap: var(--space-12); height: 48px; padding: 0 18px; font-size: var(--text-small); color: var(--strong); }
.player-poster[aria-disabled="true"] { cursor: progress; }
.player-poster[aria-disabled="true"] .player-poster-bar { color: var(--soft); }
.player-poster:focus-visible { outline-offset: 2px; }

.player-controls { display: flex; flex-direction: column; gap: var(--space-16); min-width: 0; }
.player-label { font-size: var(--text-meta); line-height: var(--leading-small); color: var(--soft); }
.player-overlays { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-8); margin-top: var(--space-8); }
.player-choice { display: flex; align-items: center; gap: var(--space-8); }
.player-choice .player-label { flex: none; width: var(--space-64); }
.player-choice button { flex: 1; }
.player-controls :is(.player-overlays, .player-choice) button { height: var(--space-32); font-size: var(--text-small); color: var(--soft); background: var(--rail); border: 1px solid var(--hairline); border-radius: var(--radius-control); white-space: nowrap; }
.player-controls .player-overlays button { font: var(--mono-code) var(--mono); }
.player-controls :is(.player-overlays, .player-choice) button:not([aria-pressed="true"]):hover { color: var(--strong); border-color: var(--line); }
.player-controls button[aria-pressed="true"] { color: var(--strong); background: var(--raised); border-color: var(--soft); }
main .player-note { margin: var(--space-8) 0 0; font-size: var(--text-small); line-height: var(--leading-small); color: var(--soft); }
/* a set height, so the page stays put while the code in it grows and shrinks */
.player > .code-block { display: flex; flex-direction: column; min-width: 0; height: 240px; margin: 0; }
.player .code-head { flex: none; }
.player pre.code { flex: 1; overflow: auto; }

.setup, .setup > div:first-child, .lookup { display: grid; gap: var(--space-16); min-width: 0; }
.setup { margin-top: var(--space-16); }
.setup .code-block { margin: 0; min-width: 0; }

.fold { border-top: 1px solid var(--hairline); scroll-margin-top: var(--below-bar); }
.fold:last-child { border-bottom: 1px solid var(--hairline); }
.fold summary { display: grid; grid-template-columns: 128px minmax(0, 1fr) var(--space-16); gap: var(--space-16); align-items: baseline; padding: var(--space-12) 0; font-size: var(--text-small); line-height: var(--leading-small); cursor: pointer; list-style: none; }
.fold summary::-webkit-details-marker { display: none; }
.fold summary::after { content: "+"; font-family: var(--mono); text-align: right; color: var(--soft); }
.fold[open] summary::after { content: "\\2212"; }
.fold summary:hover :is(.fold-title, code), .fold summary:hover::after { color: var(--strong); }
.fold-title { font-weight: 500; color: var(--strong); }
.fold-hint { color: var(--soft); }
.fold-hint code { padding: 0; margin-right: var(--space-8); color: var(--soft); background: none; }
.fold-body { padding: var(--space-4) 0 var(--space-24); }
.fold-body > :first-child { margin-top: 0; }
.fold-body > :last-child { margin-bottom: 0; }

@media (min-width: 1180px) {
  .setup { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .setup > div:first-child { grid-template-rows: auto auto 1fr; }
}

@media (min-width: 1440px) {
  .player { grid-template-columns: minmax(0, 1fr) 420px; }
  .player > .code-block { grid-column: 1 / -1; }
  .lookup { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-48); align-items: start; }
}

/* the code fills what the controls leave of the player's height, and scrolls rather than adding to it */
@media (min-width: 1700px) {
  .player { grid-template-rows: auto 1fr; }
  .player-stage { grid-row: 1 / span 2; }
  .player > .code-block { grid-column: 2; height: 0; min-height: 100%; }
}
`
