import { fontPaths } from './paths'

// the site's own colours and typeface (apps/site/src/styles.css), so the docs read as part of BrawlTome
export const styles = `
@font-face {
  font-family: "Golos Text";
  font-weight: 400 900;
  font-display: swap;
  src: url("${fontPaths.latin}") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}

/* latin-ext without ğ and Ğ, which golos draws without the breve */
@font-face {
  font-family: "Golos Text";
  font-weight: 400 900;
  font-display: swap;
  src: url("${fontPaths.latinExtended}") format("woff2");
  unicode-range: U+0100-011D, U+0120-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}

:root {
  --ink: hsl(224 19.5% 13.5%);
  --rail: hsl(226 19.4% 11.5%);
  --raised: hsl(222 19.6% 18%);
  --line: hsl(221.5 20.3% 25.1%);
  --text: hsl(210 22% 86%);
  --strong: hsl(207 26% 95%);
  --soft: hsl(213.3 16% 68%);
  --primary: hsl(212 92% 65%);
  --hairline: hsl(222 19.5% 20%);
  --green: hsl(150 45% 64%);
  --blue: hsl(212 92% 70%);
  --amber: hsl(38 80% 66%);
  --orange: hsl(22 85% 70%);
  --red: hsl(2 85% 74%);
  --literal: hsl(150 35% 68%);
  --sans: "Golos Text", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --text-title: 28px;
  --text-heading: 20px;
  --text-subheading: 16px;
  --text-body: 15px;
  --text-small: 14px;
  --text-meta: 13px;
  --mono-code: 13px;
  --mono-small: 12px;
  --mono-micro: 11px;
  --leading-title: 36px;
  --leading-heading: 28px;
  --leading-body: 24px;
  --leading-small: 20px;
  --space-4: 4px;
  --space-8: 8px;
  --space-12: 12px;
  --space-16: 16px;
  --space-24: 24px;
  --space-32: 32px;
  --space-48: 48px;
  --space-64: 64px;
  --radius-small: 4px;
  --radius-control: 6px;
  --radius-panel: 8px;
  --sidebar-width: 272px;
  /* the logo and the search field share one height, with the bar's 16px all around them */
  --control-height: 40px;
  --icon-gap: var(--space-12);
  --method-width: 36px;
  --bar-height: calc(var(--control-height) + 2 * var(--space-16));
  --logo-height: var(--control-height);
  --below-bar: var(--space-32);
  --page-top: var(--space-48);
  --page-padding: var(--space-48);
  --page-width: 1496px;
  --panel-head-height: 40px;
  --answer-height: min(600px, 55dvh);
  --examples-width: 540px;
  --examples-gap: var(--space-48);
  --code-foreground: var(--text);
  --code-background: transparent;
  --code-token-comment: var(--soft);
  --code-token-keyword: hsl(212 80% 72%);
  --code-token-string: var(--literal);
  --code-token-string-expression: var(--literal);
  --code-token-constant: hsl(35 70% 70%);
  --code-token-function: var(--strong);
  --code-token-parameter: var(--text);
  --code-token-punctuation: var(--soft);
  --code-token-link: var(--primary);
  color-scheme: dark;
}

* { box-sizing: border-box; }
[hidden] { display: none !important; }

html { background: var(--ink); color: var(--text); -webkit-font-smoothing: antialiased; scroll-padding-top: var(--below-bar); }

body {
  margin: 0;
  font: var(--text-body) / var(--leading-body) var(--sans);
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  grid-template-rows: var(--bar-height) 1fr;
  align-items: start;
  min-height: 100vh;
}

::selection { background: var(--primary); color: hsl(224 30% 12%); }

a { color: var(--primary); text-decoration: none; }
a:hover { text-decoration: underline; }
:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: var(--radius-small); }

button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }

kbd { font: var(--mono-micro) / var(--leading-small) var(--mono); color: var(--soft); padding: 0 var(--space-4); min-width: var(--leading-small); text-align: center; border: 1px solid var(--line); border-radius: var(--radius-small); }

.skip { position: absolute; top: calc(-1 * var(--space-64)); left: var(--space-12); z-index: 20; padding: var(--space-8) var(--space-12); background: var(--raised); color: var(--strong); border-radius: var(--radius-control); }
.skip:focus { top: var(--space-12); }

/* the name and search head the sidebar column; on a phone they become a bar across the page */
.top-bar {
  grid-column: 1;
  grid-row: 1;
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: var(--space-16);
  height: var(--bar-height);
  padding: 0 var(--space-16);
  background: var(--rail);
  border-right: 1px solid var(--line);
}
/* the line under the bar is inset like the group lines below it */
.top-bar::after { content: ""; position: absolute; right: var(--space-16); bottom: 0; left: var(--space-16); border-bottom: 1px solid var(--hairline); }
.brand { flex: none; display: block; }
.brand:hover { text-decoration: none; }
.brand img { display: block; width: auto; height: var(--logo-height); }

.top-bar-tools { flex: 1; display: flex; justify-content: flex-end; gap: var(--space-4); }

.icon { flex: none; display: block; width: var(--space-16); height: var(--space-16); }

/* the key sits as far from the right edge as from the top and bottom */
.search-open { flex: 1; display: flex; align-items: center; gap: var(--space-8); height: var(--control-height); padding: 0 var(--space-8) 0 var(--space-12); font-size: var(--text-small); color: var(--soft); background: var(--ink); border: 1px solid var(--line); border-radius: var(--radius-panel); }
.search-open kbd { margin-left: auto; }
.search-open:hover { color: var(--strong); border-color: var(--soft); }

.menu-toggle { position: absolute; opacity: 0; pointer-events: none; }
.menu-toggle, .menu-label { display: none; }

/* a link's hover background reaches 8px past its icon, to the search field's edges */
.sidebar {
  grid-column: 1;
  grid-row: 2;
  position: sticky;
  top: var(--bar-height);
  z-index: 10;
  height: calc(100vh - var(--bar-height));
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  padding: 0 var(--space-16) var(--space-16);
  background: var(--rail);
  border-right: 1px solid var(--line);
}

/* groups are split by a hairline, and their names step back so the pages lead */
.sidebar h2 { font-size: var(--text-meta); font-weight: 500; line-height: var(--leading-small); color: var(--soft); margin: var(--space-16) var(--space-8) var(--space-4); }
.sidebar h2:not(:first-child) { margin: var(--space-16) 0 var(--space-4); padding: var(--space-16) var(--space-8) 0; border-top: 1px solid var(--hairline); }
.sidebar ul { list-style: none; margin: 0; padding: 0; }
.sidebar li a { display: flex; align-items: center; gap: var(--icon-gap); padding: var(--space-4) var(--space-8); border-radius: var(--radius-control); color: var(--text); font-size: var(--text-small); line-height: var(--leading-body); }
.sidebar li a .icon { color: var(--soft); }
.sidebar li a:hover { color: var(--strong); background: var(--raised); text-decoration: none; }
.sidebar li a:hover .icon, .sidebar a[aria-current] .icon { color: var(--strong); }
.sidebar li a[aria-current="page"] { color: var(--strong); font-weight: 500; }
.sidebar li:not(:has([aria-current="location"])) > a[aria-current="page"] { background: var(--raised); box-shadow: inset 0 0 0 1px var(--line); }
/* a page's sections line up with its title, past the icon */
/* a page's sections hang off a line under its icon; the section you're reading lights its stretch of the line */
.sidebar ul ul { position: relative; margin: var(--space-4) 0 var(--space-8); }
.sidebar ul ul::before { content: ""; position: absolute; top: 0; bottom: 0; left: calc(var(--space-16) - 0.5px); width: 1px; background: var(--line); }
.sidebar ul ul a { position: relative; }
.sidebar ul ul a[aria-current="location"]::before { content: ""; position: absolute; top: var(--space-4); bottom: var(--space-4); left: calc(var(--space-16) - 0.5px); width: 1px; background: var(--strong); }
.sidebar ul ul a { padding-left: calc(var(--space-8) + var(--space-16) + var(--icon-gap)); color: var(--soft); font-size: var(--text-meta); line-height: var(--leading-small); }
.sidebar ul ul a[aria-current="location"] { color: var(--strong); }
.sidebar ul ul a:hover { background: none; }
.sidebar li:not(.is-endpoint) + .is-endpoint { margin-top: var(--space-8); }
:is(.sidebar, .search) .method { flex: none; width: var(--method-width); font-size: var(--mono-micro); line-height: var(--space-16); letter-spacing: 0.02em; }
.sidebar-foot { margin: auto 0 0; padding-top: var(--space-12); border-top: 1px solid var(--hairline); }
.sidebar > ul:last-of-type { margin-bottom: var(--space-24); }
.sidebar-foot a { display: flex; align-items: center; gap: var(--icon-gap); padding: var(--space-4) var(--space-8); border-radius: var(--radius-control); color: var(--soft); font-size: var(--text-meta); line-height: var(--leading-body); }
.sidebar-foot a:hover { color: var(--strong); background: var(--raised); text-decoration: none; }

main { grid-column: 2; grid-row: 1 / span 2; width: 100%; max-width: var(--page-width); margin: 0 auto; padding: var(--page-top) var(--page-padding) var(--space-64); }

/* a heading's own bottom margin sets the gap to what follows, whatever that is */
main h1 { color: var(--strong); font-size: var(--text-title); font-weight: 600; line-height: var(--leading-title); margin: 0 0 var(--space-12); letter-spacing: -0.015em; overflow-wrap: anywhere; }
main h2 { color: var(--strong); font-size: var(--text-heading); font-weight: 600; line-height: var(--leading-heading); margin: var(--space-48) 0 var(--space-12); letter-spacing: -0.005em; }
main h3 { color: var(--strong); font-size: var(--text-subheading); font-weight: 600; line-height: var(--leading-body); margin: var(--space-32) 0 var(--space-8); }
main :is(h1, h2, h3) { text-wrap: balance; }
main :is(h1, h2, h3) + :is(p, ul, ol, .code-block, .code-tabs, .table) { margin-top: 0; }
main p, main li { max-width: 66ch; overflow-wrap: break-word; text-wrap: pretty; }
main p { margin: var(--space-12) 0; }
main ul, main ol { padding-left: var(--space-24); margin: var(--space-12) 0; }
main li { margin: var(--space-4) 0; }
main li::marker { color: var(--soft); }
main strong { color: var(--strong); font-weight: 600; }

/* the group a page sits in, above its title, for whoever lands here from search */
main .page-group { margin: 0 0 var(--space-4); font-size: var(--text-meta); font-weight: 500; line-height: var(--leading-small); color: var(--soft); }

.anchor { margin-left: var(--space-4); color: var(--soft); font-weight: 400; opacity: 0; }
.anchor:hover { color: var(--primary); text-decoration: none; }
h2:hover .anchor, h3:hover .anchor, .anchor:focus-visible { opacity: 1; }

/* line-height 1 keeps a line with code in it as tall as one without */
main code { font-family: var(--mono); font-size: var(--mono-code); line-height: 1; font-variant-ligatures: none; color: var(--text); background: color-mix(in srgb, var(--raised) 55%, transparent); padding: 1px var(--space-4); border-radius: var(--radius-small); }
main a code { color: var(--primary); }

.row { margin-top: var(--space-16); }
.row:first-child { margin-top: 0; }
.row-section { margin-top: var(--space-48); }
.row > :first-child, .row-text > :first-child { margin-top: 0; }
.row > :last-child, .row-text > :last-child { margin-bottom: 0; }
.row > .table { max-width: 1040px; }
.row-aside { margin-top: var(--space-16); }
.row .row-aside > * { margin: 0; }
.row .row-aside > * + * { margin-top: var(--space-12); }
.readme .row-subsection { margin-top: var(--space-32); }
.readme .row .row-aside > * + * { margin-top: var(--space-24); }
.readme .row > .table { max-width: none; }

.steps { counter-reset: step; }
.steps .row-section h2::before { counter-increment: step; content: counter(step); display: inline-block; min-width: var(--space-24); font: 500 var(--text-subheading) var(--mono); color: var(--soft); }

/* the overview's own sections are short, so they take the sub-heading size under the page title */
.opening-text h2 { margin: var(--space-32) 0 var(--space-8); font-size: var(--text-subheading); line-height: var(--leading-body); letter-spacing: 0; }
.opening-request { margin-top: var(--space-24); }
.opening-request .row > * { margin: 0; }
.opening-request .row > * + * { margin-top: var(--space-12); }

.code-block { margin: var(--space-16) 0; background: var(--rail); border: 1px solid var(--hairline); border-radius: var(--radius-panel); overflow: hidden; }
.code-head { display: flex; align-items: center; justify-content: space-between; height: var(--panel-head-height); padding: 0 var(--space-8) 0 var(--space-16); }
.code-label { font: var(--mono-small) / var(--leading-small) var(--mono); color: var(--soft); }
.code-tabs-bar button { padding: var(--space-4) var(--space-8); font-size: var(--text-meta); line-height: var(--leading-small); color: var(--soft); border-radius: var(--radius-control); }
.copy { display: flex; align-items: center; justify-content: center; width: var(--space-32); height: var(--space-32); color: var(--soft); border-radius: var(--radius-control); }
.copy:hover, .code-tabs-bar button:hover { color: var(--strong); background: var(--raised); }
.copy[data-state="copied"] { color: var(--green); }
.copy[data-state="failed"] { color: var(--red); }
pre.code { margin: 0; padding: 0 var(--space-16) var(--space-16); overflow-x: auto; font: var(--mono-code) / var(--leading-small) var(--mono); font-variant-ligatures: none; tab-size: 2; }
pre.code:focus-visible { outline-offset: -2px; }
pre.code code { background: none; padding: 0; font-size: inherit; line-height: inherit; color: inherit; }

.code-tabs { margin: var(--space-16) 0; }
.code-tabs .code-block { margin: 0; }
.code-tabs .code-block + .code-block { margin-top: var(--space-12); }
.code-tabs.is-tabbed { position: relative; background: var(--rail); border: 1px solid var(--hairline); border-radius: var(--radius-panel); overflow: hidden; }
.code-tabs-bar { display: flex; align-items: center; gap: var(--space-4); height: var(--panel-head-height); padding: 0 var(--space-8); }
.code-tabs-bar button { font-family: var(--mono); font-size: var(--mono-small); }
.code-tabs-bar button[aria-pressed="true"] { color: var(--strong); background: var(--raised); }
.code-tabs.is-tabbed .code-block { margin: 0; background: none; border: 0; border-radius: 0; }
.is-tabbed .code-head { position: absolute; top: 0; right: 0; border: 0; }
.is-tabbed .code-label { display: none; }

.answer-example { margin-top: var(--space-12); }
.answer-example .code-block { margin: 0; }
.answer-example .code-label { color: var(--green); }
.answer-foot { display: block; width: 100%; height: var(--space-32); font-size: var(--text-meta); line-height: var(--leading-small); color: var(--soft); border-top: 1px solid var(--hairline); }
.answer-foot:hover { color: var(--strong); background: var(--raised); }
.answer-foot:focus-visible { outline-offset: -2px; }

.table { overflow-x: auto; margin: var(--space-16) 0; }
table { border-collapse: collapse; font-size: var(--text-small); line-height: var(--leading-small); font-variant-numeric: tabular-nums; width: 100%; }
th, td { text-align: left; border-bottom: 1px solid var(--hairline); vertical-align: top; }
th { border-bottom-color: var(--line); padding: 0 var(--space-24) var(--space-8) 0; font-size: var(--text-meta); font-weight: 500; color: var(--soft); white-space: nowrap; }
td { padding: var(--space-8) var(--space-24) var(--space-8) 0; }
td:first-child code { white-space: nowrap; }
th:last-child, td:last-child { padding-right: 0; }

/* things to look up: the name and type on the left, what it does on the right */
.entries { container-type: inline-size; }
main .entries { padding: 0; margin: 0; list-style: none; }
main .entries > li { display: grid; gap: var(--space-4) var(--space-24); max-width: none; margin: 0; padding: var(--space-12) 0; }
main .entries > li:first-child { padding-top: var(--space-4); }
.entries > li + li { border-top: 1px solid var(--hairline); }
main .entries code { overflow-wrap: anywhere; }
main .entry-name code { display: block; padding: 0; font-size: var(--text-small); font-weight: 600; line-height: var(--leading-body); color: var(--strong); background: none; }
.entry-type { font: var(--mono-small) / var(--leading-small) var(--mono); color: var(--soft); overflow-wrap: anywhere; }
main .entry-text p { margin: 0; }
main .entry-text .entry-notes { font-size: var(--text-small); color: var(--soft); }
main .entry-notes code { padding: 0; background: none; }
.swatch { display: inline-block; width: var(--space-12); height: var(--space-12); margin-right: var(--space-4); vertical-align: -1px; border: 1px solid var(--line); border-radius: 3px; }
@container (min-width: 480px) {
  main .entries > li { grid-template-columns: minmax(0, 200px) minmax(0, 1fr); }
}
@container (min-width: 900px) {
  main .entries > li { grid-template-columns: minmax(0, 480px) minmax(0, 1fr); }
}

main img { display: block; width: 100%; height: auto; border-radius: var(--radius-control); }
main p:has(> img) { max-width: none; }

/* pictures side by side, each under its name and over what it shows. every column keeps its gap, so they stay one
   size, and the table is wider by the last one */
.table-pictures { overflow-x: clip; }
.table-pictures table { width: calc(100% + var(--space-24)); table-layout: fixed; }
.table-pictures :is(th, td) { padding: 0 var(--space-24) var(--space-8) 0; border: 0; }
.table-pictures tr:last-child td { padding-bottom: 0; }
.row:has(img) + .row:not(.row-section, .row-subsection) { margin-top: var(--space-24); }

.method { font-family: var(--mono); font-weight: 600; color: var(--soft); }
.method-get { color: var(--green); }
.method-post { color: var(--blue); }
.method-put { color: var(--amber); }
.method-patch { color: var(--orange); }
.method-delete { color: var(--red); }

.status { font: 500 var(--mono-code) / var(--leading-small) var(--mono); font-variant-numeric: tabular-nums; }
.status-2xx { color: var(--green); }
.status-4xx { color: var(--amber); }
.status-5xx { color: var(--red); }
.endpoint-index { list-style: none; margin: 0; padding: 0; }
main .endpoint-index li { max-width: none; margin: 0; }
.endpoint-index li + li { border-top: 1px solid var(--hairline); }
.endpoint-index a { display: block; padding: var(--space-8) var(--space-16); color: var(--strong); }
.endpoint-index a:hover { text-decoration: none; background: var(--raised); }
.endpoint-title { display: block; font-size: var(--text-small); font-weight: 500; line-height: var(--leading-small); }
.endpoint-route { display: block; font: var(--mono-small) / var(--leading-small) var(--mono); color: var(--soft); overflow-wrap: anywhere; }

.area-index h3 { margin: 0 0 var(--space-8); }
.area-index h3 span { margin-left: var(--space-8); font-size: var(--text-meta); font-weight: 400; color: var(--soft); }
.area-index + .area-index { margin-top: var(--space-32); }
.area-index .endpoint-index { max-width: 1040px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.area-index .endpoint-index li + li { border-top-color: var(--line); }
.area-index .endpoint-index a { display: grid; grid-template-columns: minmax(0, 380px) minmax(0, 1fr); align-items: baseline; column-gap: var(--space-24); padding: var(--space-8) 0; }
.area-index .endpoint-index a:hover { background: none; }
.area-index .endpoint-index a:hover .endpoint-title { color: var(--primary); }
.area-index .endpoint-route { order: -1; font-size: var(--mono-code); color: var(--strong); }
.area-index .endpoint-title { font-weight: 400; color: var(--text); }

.area-endpoints { margin: var(--space-24) 0; background: var(--rail); border: 1px solid var(--hairline); border-radius: var(--radius-panel); overflow: hidden; }
main .area-endpoints-title { display: flex; align-items: center; max-width: none; height: var(--panel-head-height); margin: 0; padding: 0 var(--space-16); font: var(--mono-small) / var(--leading-small) var(--mono); color: var(--soft); border-bottom: 1px solid var(--hairline); }
.area-text > :first-child { margin-top: 0; }

.pager { display: flex; justify-content: space-between; gap: var(--space-24); margin-top: var(--space-64); padding-top: var(--space-24); border-top: 1px solid var(--hairline); }
.pager a { display: flex; flex-direction: column; gap: var(--space-4); color: var(--strong); font-weight: 500; }
.pager a:hover { color: var(--primary); text-decoration: none; }
.pager-next { align-items: flex-end; text-align: right; }
.pager-label { color: var(--soft); font-size: var(--text-meta); font-weight: 400; line-height: var(--leading-small); }
.pager-title { display: inline-flex; align-items: center; gap: var(--space-8); }
.pager .icon { color: var(--soft); }
.pager a:hover .icon { color: inherit; }
@media (prefers-reduced-motion: no-preference) {
  .pager .icon { transition: transform 150ms ease-out; }
  .pager-previous:hover .icon { transform: translateX(-2px); }
  .pager-next:hover .icon { transform: translateX(2px); }
}

.endpoint { margin-top: var(--space-48); padding-top: var(--space-48); border-top: 1px solid var(--line); }
.endpoint h2 { margin-top: 0; }
.endpoint-details h3 .status { margin-left: var(--space-8); }
.route { display: flex; flex-wrap: wrap; gap: 0 var(--space-8); margin: 0 0 var(--space-12); font: var(--mono-code) / var(--leading-body) var(--mono); color: var(--strong); overflow-wrap: anywhere; }
.route + p { margin-top: 0; }

.fields { list-style: none; margin: 0; padding: 0; container-type: inline-size; }
main .fields > li { max-width: none; margin: 0; padding: var(--space-12) 0; }
.fields > li + li { border-top: 1px solid var(--hairline); }
.endpoint-details > .fields { border-top: 1px solid var(--line); }
.field-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--space-8); line-height: var(--leading-small); }
main .field-name { font-weight: 600; background: none; padding: 0; }
.field-type { font: var(--mono-small) / var(--leading-small) var(--mono); color: var(--soft); overflow-wrap: anywhere; }
.literal { color: var(--literal); }
.type-or { font: var(--mono-small) / var(--leading-small) var(--mono); color: var(--soft); }
.field-flag { font-size: var(--text-meta); color: var(--soft); }
.field-flag.is-required { color: var(--amber); }
.field-description { max-width: 72ch; margin-top: var(--space-4); font-size: var(--text-small); line-height: var(--leading-small); text-wrap: pretty; }
.answer-type { margin: 0; }

/* with room, a field's name and type take a column and its description the next, so the names scan as a list */
@container (min-width: 560px) {
  main .fields > li:has(> .field-head) { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); column-gap: var(--space-24); align-items: baseline; padding: var(--space-8) 0; }
  .fields > li > .field-description { grid-column: 2; margin-top: 0; }
  .fields > li > .field-children { grid-column: 1 / -1; }
}

.fields summary { cursor: pointer; list-style: none; border-radius: var(--radius-small); }
.fields summary::-webkit-details-marker { display: none; }
.fields summary::before { content: ""; flex: none; width: 5px; height: 5px; margin: 0 3px 0 2px; border: solid var(--soft); border-width: 0 1.5px 1.5px 0; transform: translateY(-1px) rotate(-45deg); }
.fields details[open] > summary::before { transform: translateY(-2px) rotate(45deg); }
.fields summary:hover, .fields summary:hover .variant-count { color: var(--strong); }
.field-children { margin-top: var(--space-4); }
.field-children > summary { display: inline-flex; align-items: center; gap: var(--space-4); font-size: var(--text-meta); line-height: var(--leading-small); color: var(--soft); }
.fields details:not([open]) > summary > .when-open, .fields details[open] > summary > .when-closed { display: none; }
.field-children > .fields, .variant > .fields { margin-top: var(--space-8); padding: 0 var(--space-16); background: var(--rail); border: 1px solid var(--hairline); border-radius: var(--radius-panel); }
.variant > summary { display: flex; align-items: center; gap: var(--space-4); line-height: var(--leading-small); }
.variant-label { min-width: 0; }
.variant-count { margin-left: auto; font-size: var(--text-meta); color: var(--soft); white-space: nowrap; }

dialog.search {
  width: min(600px, calc(100vw - var(--space-32)));
  max-height: min(520px, calc(100dvh - 96px));
  margin-top: 12vh;
  padding: 0;
  flex-direction: column;
  background: var(--raised);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
}
dialog.search[open] { display: flex; }
dialog.search::backdrop { background: hsl(226 19% 6% / 0.7); }
.search-field { display: flex; align-items: center; gap: var(--space-12); padding: 0 var(--space-16); color: var(--soft); border-bottom: 1px solid var(--line); }
.search input { flex: 1; min-width: 0; padding: var(--space-16) 0; font: inherit; font-size: var(--text-subheading); color: var(--strong); background: none; border: 0; outline: none; }
.search input::placeholder { color: var(--soft); }
.search input::-webkit-search-cancel-button { display: none; }
.search ul { list-style: none; margin: 0; padding: var(--space-8); overflow-y: auto; }
.search a { display: flex; align-items: center; gap: var(--space-12); padding: var(--space-8) var(--space-12); border-radius: var(--radius-control); font-size: var(--text-small); line-height: var(--leading-small); }
.search a:hover, .search a:focus-visible { background: var(--line); text-decoration: none; outline: none; }
.search-title { color: var(--strong); }
.search-detail { font: var(--mono-small) var(--mono); color: var(--soft); }
.search-context { margin-left: auto; font-size: var(--text-meta); color: var(--soft); white-space: nowrap; }
.search-mark { flex: none; display: flex; width: var(--method-width); color: var(--soft); }
.search-empty { margin: 0; padding: var(--space-24) var(--space-16); color: var(--soft); }
.search-keys { display: flex; gap: var(--space-16); margin: 0; padding: var(--space-8) var(--space-16); font-size: var(--text-meta); line-height: var(--leading-small); color: var(--soft); border-top: 1px solid var(--line); }
.search-keys kbd { margin-right: var(--space-4); }

@media (min-width: 1180px) {
  .row-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: var(--examples-gap); align-items: start; }
  /* the code stays beside the text it belongs to while a long text scrolls past */
  .row-aside { margin-top: 0; position: sticky; top: var(--below-bar); }
  .opening { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: var(--examples-gap); align-items: start; }
  .opening-request { position: sticky; top: var(--below-bar); margin-top: 0; }
}

/* a readme is mostly text and tables: a narrow text column keeps a section's heading beside its tables and code */
@media (min-width: 1440px) {
  .readme .row-split { grid-template-columns: clamp(320px, 31%, 440px) minmax(0, 1fr); }
  .readme .row-text { position: sticky; top: var(--below-bar); }
  .readme .row-aside { position: static; }
}

@media (min-width: 1180px) and (max-width: 1439px) {
  .readme .row-split { display: block; }
  .readme .row-aside { position: static; margin-top: var(--space-16); }
}

@media (min-width: 1280px) {
  .endpoint, .area-introduction { display: grid; grid-template-columns: minmax(0, 1fr) var(--examples-width); column-gap: var(--examples-gap); }
  .endpoint { grid-template-rows: auto 1fr; grid-template-areas: "head examples" "details examples"; }
  .area-introduction { grid-template-rows: auto 1fr; grid-template-areas: "title endpoints" "text endpoints"; }
  .area-introduction h1 { grid-area: title; }
  .area-text { grid-area: text; }
  .area-endpoints { grid-area: endpoints; position: sticky; top: var(--below-bar); align-self: start; margin: 0; }
  .endpoint-head { grid-area: head; }
  .endpoint-details { grid-area: details; }
  .endpoint-examples { grid-area: examples; position: sticky; top: var(--below-bar); align-self: start; }
  .endpoint-examples .code-tabs { margin: 0; }
  /* in the sticky column the answer scrolls in place, so the column stays on screen; opened, the column scrolls away */
  .answer-example:not(.is-open) pre.code { max-height: var(--answer-height); overflow: auto; }
  .endpoint-examples:has(.is-open) { position: static; }
}

@media (max-width: 1539px) {
  :root { --examples-width: 440px; --examples-gap: var(--space-32); --page-padding: var(--space-32); }
}

@media (max-width: 860px) {
  :root { --bar-height: 56px; --logo-height: var(--space-32); --page-top: var(--space-24); --page-padding: var(--space-16); --below-bar: calc(var(--bar-height) + var(--space-24)); }
  body { display: block; }
  /* a narrow table scrolls sideways rather than squeezing a column to a word per line */
  .table table { min-width: 560px; }
  .table-pictures { overflow-x: auto; }
  .table-pictures table { min-width: 760px; }
  .top-bar { justify-content: space-between; padding: 0 var(--space-8) 0 var(--space-16); border-right: 0; border-bottom: 1px solid var(--line); }
  .top-bar::after { display: none; }
  .search-open { flex: none; height: auto; border: 0; }
  .search-open, .menu-label { padding: var(--space-8) var(--space-12); font-size: var(--text-small); line-height: var(--leading-small); color: var(--text); background: none; border-radius: var(--radius-control); cursor: pointer; }
  .search-open kbd, .search-keys { display: none; }
  .menu-toggle, .menu-label { display: block; }
  .menu-toggle:focus-visible ~ .top-bar .menu-label { outline: 2px solid var(--primary); }
  .menu-toggle:checked ~ .top-bar .menu-label { color: var(--strong); background: var(--raised); }
  .sidebar { display: none; position: fixed; top: var(--bar-height); left: 0; right: 0; z-index: 9; height: auto; max-height: calc(100dvh - var(--bar-height)); padding: var(--space-8) var(--space-16) var(--space-24); border-right: 0; border-bottom: 1px solid var(--line); }
  .menu-toggle:checked ~ .sidebar { display: flex; }
  .sidebar li a { padding: var(--space-8); font-size: var(--text-body); }
  .sidebar ul ul a { padding: var(--space-8) var(--space-8) var(--space-8) calc(var(--space-8) + var(--space-16) + var(--icon-gap)); font-size: var(--text-small); }
  .row-section { margin-top: var(--space-32); }
  main h2 { margin-top: var(--space-32); }
  .anchor { opacity: 0.7; }
  .endpoint { margin-top: var(--space-32); padding-top: var(--space-32); }
  .area-index .endpoint-index a { display: block; }
  .area-index .endpoint-title { font-weight: 500; color: var(--strong); }
  .area-index .endpoint-route { font-size: var(--mono-small); color: var(--soft); }
  .pager { margin-top: var(--space-48); }
}
`
