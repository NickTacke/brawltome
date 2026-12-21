import { playerStyles } from './player/styles'

// only the package pages with a player carry these
export const packageStyles = `${playerStyles}
.part { margin-top: var(--space-48); padding-top: var(--space-48); border-top: 1px solid var(--line); }
.part h2 { margin-top: 0; }

.setup { display: grid; gap: var(--space-16) var(--space-48); }
.setup > * { min-width: 0; }
.setup .code-block { margin: var(--space-16) 0 0; }
.setup > .code-block { margin: 0; }

/* the list and the task it shows, split by a line */
.tasks { display: grid; gap: var(--space-24); margin-top: var(--space-24); }
main .task-list { margin: 0; padding: 0; list-style: none; }
main .task-list li { max-width: none; margin: 0; border-bottom: 1px solid var(--hairline); }
main .task-list li:first-child { border-top: 1px solid var(--hairline); }
.task-list a { display: block; padding: var(--space-12); font-size: var(--text-body); line-height: var(--space-24); color: var(--soft); }
.task-list a:hover { color: var(--strong); text-decoration: none; }
.task-list a[aria-current] { color: var(--strong); background: var(--raised); }
.task { display: grid; gap: var(--space-24) var(--space-32); align-content: start; min-width: 0; }
.tasks:not(.shows-one) .task { padding-top: var(--space-24); border-top: 1px solid var(--hairline); }
.task > * { min-width: 0; }
main .task h3 { margin: 0 0 var(--space-4); font-size: var(--text-heading); line-height: var(--leading-heading); }
main .task p { margin: 0; max-width: none; font-size: var(--text-subheading); }
.task .code-block { margin: var(--space-16) 0 0; }
.task .task-result .code-block { margin: 0; }
.task .table { margin: var(--space-24) 0 0; }
main .task-text > ul { display: grid; gap: 0 var(--space-32); margin: var(--space-16) 0 0; padding: 0; list-style: none; }
main .task-text > ul > li { display: flex; gap: var(--space-4); max-width: none; margin: 0; padding: var(--space-12) 0; border-bottom: 1px solid var(--hairline); }
.task-text kbd { min-width: var(--space-32); padding: 0 var(--space-8); font-size: var(--mono-code); line-height: 26px; color: var(--strong); background: var(--raised); }
.task-text kbd:first-of-type { margin-left: auto; }

/* every option: its code, then a few words. a line between options, and one between the columns */
main .options-lead code { white-space: nowrap; }
main .options-lead p { max-width: none; margin: 0; color: var(--soft); }
.options { display: grid; margin-top: var(--space-24); }
.options > div { min-width: 0; }
.option-group { container-type: inline-size; }
main .option-group h3 { margin: 0; padding: var(--space-24) 0 var(--space-8); font-size: var(--text-body); font-weight: 500; line-height: var(--leading-body); }
.option-group ul { margin: 0; padding: 0; list-style: none; }
main .option-group li { display: grid; column-gap: var(--space-24); align-items: baseline; max-width: none; margin: 0; padding: var(--space-8) 0; border-top: 1px solid var(--hairline); }
main .option-group li:first-child { border-top-color: var(--line); }
main .option-group li > code { padding: 0; font-size: var(--mono-code); line-height: var(--leading-body); white-space: pre-wrap; overflow-wrap: anywhere; background: none; }
.swatch { display: inline-block; width: var(--space-12); height: var(--space-12); margin-right: var(--space-8); vertical-align: -1px; border: 1px solid var(--line); border-radius: 3px; }
@container (min-width: 480px) {
  main .option-group li { grid-template-columns: 304px minmax(0, 1fr); }
}

@media (min-width: 720px) {
  main .task-text > ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 1180px) {
  .setup { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
  .tasks.shows-one { grid-template-columns: 232px minmax(0, 1fr); gap: var(--space-32); }
  .tasks.shows-one .task { padding-left: var(--space-32); border-left: 1px solid var(--hairline); }
}

@media (min-width: 1440px) {
  .task:has(.task-result) { grid-template-columns: minmax(420px, 5fr) minmax(0, 6fr); }
  .options { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .options > div:first-child { padding-right: var(--space-32); }
  .options > div:last-child { padding-left: var(--space-32); border-left: 1px solid var(--hairline); }
}
`
