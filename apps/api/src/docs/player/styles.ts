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
.player-overlays.is-wide { grid-template-columns: repeat(2, minmax(0, 1fr)); }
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

@media (max-width: 359px) {
  .player-overlays { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .player-overlays.is-wide { grid-template-columns: minmax(0, 1fr); }
}

@media (min-width: 1440px) {
  .player { grid-template-columns: minmax(0, 1fr) 420px; }
  .player-overlays { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .player > .code-block { grid-column: 1 / -1; }
}

/* the code fills what the controls leave of the player's height, and scrolls rather than adding to it */
@media (min-width: 1700px) {
  .player { grid-template-rows: auto 1fr; }
  .player-stage { grid-row: 1 / span 2; }
  .player > .code-block { grid-column: 2; height: 0; min-height: 100%; }
}
`
