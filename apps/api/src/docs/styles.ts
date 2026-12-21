// the site's own colours (apps/site/src/styles.css), so the docs read as part of BrawlTome
export const styles = `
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
  --violet: hsl(255 75% 83%);
  --literal: hsl(150 35% 68%);
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --sidebar-width: 272px;
  --bar-height: 52px;
  --below-bar: calc(var(--bar-height) + 24px);
  --page-padding: 48px;
  --examples-width: 540px;
  --examples-gap: 56px;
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
  font: 15px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  grid-template-rows: var(--bar-height) 1fr;
  min-height: 100vh;
}

::selection { background: var(--primary); color: hsl(224 30% 12%); }

a { color: var(--primary); text-decoration: none; }
a:hover { text-decoration: underline; }
:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: 4px; }

button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }

kbd { font: 11px/1.5 var(--mono); color: var(--soft); padding: 0 6px; border: 1px solid var(--line); border-radius: 4px; }

.skip { position: absolute; top: -64px; left: 12px; z-index: 20; padding: 8px 12px; background: var(--raised); color: var(--strong); border-radius: 6px; }
.skip:focus { top: 12px; }

.top-bar {
  grid-column: 1 / -1;
  position: sticky;
  top: 0;
  z-index: 10;
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  align-items: center;
  background: var(--rail);
  border-bottom: 1px solid var(--line);
}
.brand { padding-left: 20px; color: var(--strong); font-weight: 600; font-size: 15px; }
.brand:hover { text-decoration: none; }
.brand span { margin-left: 2px; font-weight: 400; color: var(--soft); }

/* as wide as the page under it, so the search ends where the examples do */
.top-bar-tools { display: flex; justify-content: flex-end; gap: 4px; width: 100%; max-width: 1496px; margin: 0 auto; padding: 0 var(--page-padding); }

.search-open {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 240px;
  padding: 4px 6px 4px 12px;
  font-size: 13.5px;
  color: var(--soft);
  background: var(--raised);
  border-radius: 6px;
}
.search-open:hover { color: var(--strong); }
.search-open kbd { border-color: transparent; }

.menu-toggle { position: absolute; opacity: 0; pointer-events: none; }
.menu-toggle, .menu-label { display: none; }

.sidebar {
  position: sticky;
  top: var(--bar-height);
  height: calc(100vh - var(--bar-height));
  overflow-y: auto;
  padding: 0 16px 32px 20px;
  background: var(--rail);
  border-right: 1px solid var(--line);
}

.sidebar h2 { font-size: 12.5px; font-weight: 600; color: var(--strong); margin: 24px 0 5px; }
.sidebar ul { list-style: none; margin: 0; padding: 0; }
.sidebar li a { display: flex; align-items: baseline; gap: 8px; padding: 4px 10px; margin: 0 -10px; border-radius: 6px; color: var(--text); font-size: 13.5px; line-height: 1.45; }
.sidebar li a:hover { color: var(--strong); background: var(--raised); text-decoration: none; }
.sidebar li a[aria-current="page"] { color: var(--strong); font-weight: 500; }
.sidebar li:not(:has([aria-current="location"])) > a[aria-current="page"] { background: var(--raised); }
.sidebar ul ul { margin: 1px 0 8px; }
.sidebar ul ul a { padding: 3px 10px 3px 22px; color: var(--soft); font-size: 13px; }
.sidebar ul ul a[aria-current="location"] { color: var(--strong); background: var(--raised); }
.sidebar li:not(.is-endpoint) + .is-endpoint { margin-top: 6px; }
.sidebar .method { flex: none; width: 30px; font-size: 10px; letter-spacing: 0.02em; }
.sidebar-foot { margin: 26px 0 0; font-size: 13px; }
.sidebar-foot a { color: var(--soft); }

main { width: 100%; max-width: 1496px; margin: 0 auto; padding: 36px var(--page-padding) 72px; }
main.linear { max-width: 1000px; }

main h1 { color: var(--strong); font-size: 27px; font-weight: 650; line-height: 1.2; margin: 0 0 10px; letter-spacing: -0.02em; overflow-wrap: anywhere; }
main h2 { color: var(--strong); font-size: 19px; font-weight: 600; line-height: 1.3; margin: 36px 0 8px; letter-spacing: -0.01em; }
main h3 { color: var(--strong); font-size: 15px; font-weight: 600; line-height: 1.4; margin: 24px 0 4px; }
main p, main li { max-width: 66ch; overflow-wrap: break-word; }
main p { margin: 10px 0; }
main ul, main ol { padding-left: 22px; margin: 12px 0; }
main li { margin: 4px 0; }
main li::marker { color: var(--soft); }
main strong { color: var(--strong); font-weight: 600; }

.anchor { margin-left: 4px; color: var(--soft); font-weight: 400; opacity: 0; }
.anchor:hover { color: var(--primary); text-decoration: none; }
h2:hover .anchor, h3:hover .anchor, .anchor:focus-visible { opacity: 1; }

main code { font-family: var(--mono); font-size: 0.86em; color: var(--strong); background: var(--raised); padding: 1px 5px; border-radius: 4px; }
main a code { color: var(--primary); }

.row { margin-top: 16px; }
.row-section { margin-top: 40px; }
.row > :first-child, .row-text > :first-child { margin-top: 0; }
.row > :last-child, .row-text > :last-child { margin-bottom: 0; }
.row > .table { max-width: 1040px; }
.row-aside { margin-top: 16px; }
.row-aside > * { margin: 0; }
.row-aside > * + * { margin-top: 12px; }

.steps { counter-reset: step; }
.steps .row-section h2 { font-size: 17px; }
.steps .row-section h2::before { counter-increment: step; content: counter(step); display: inline-block; min-width: 24px; font: 500 14px var(--mono); color: var(--soft); }

.opening-text h2 { margin: 26px 0 4px; font-size: 16px; letter-spacing: 0; }
.opening-request { margin-top: 20px; }
.opening-request .row > * { margin: 0; }
.opening-request .row > * + * { margin-top: 12px; }

.code-block { margin: 16px 0; background: var(--rail); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.code-head { display: flex; align-items: center; justify-content: space-between; min-height: 34px; padding: 2px 8px 0 14px; }
.code-label { font: 12px var(--mono); color: var(--soft); }
.copy, .code-tabs-bar button { padding: 3px 8px; font-size: 12px; line-height: 1.5; color: var(--soft); border-radius: 6px; }
.copy:hover, .code-tabs-bar button:hover { color: var(--strong); background: var(--raised); }
pre.code { margin: 0; padding: 4px 14px 12px; overflow-x: auto; font: 13px/1.6 var(--mono); tab-size: 2; }
pre.code:focus-visible { outline-offset: -2px; }
pre.code code { background: none; padding: 0; font-size: inherit; color: inherit; }

.code-tabs { margin: 16px 0; }
.code-tabs .code-block { margin: 0; }
.code-tabs .code-block + .code-block { margin-top: 12px; }
.code-tabs.is-tabbed { position: relative; background: var(--rail); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.code-tabs-bar { display: flex; align-items: center; gap: 2px; min-height: 34px; padding: 2px 8px 0; }
.code-tabs-bar button { font-family: var(--mono); }
.code-tabs-bar button[aria-pressed="true"] { color: var(--strong); background: var(--raised); }
.code-tabs.is-tabbed .code-block { margin: 0; background: none; border: 0; border-radius: 0; }
.is-tabbed .code-head { position: absolute; top: 0; right: 0; border: 0; }
.is-tabbed .code-label { display: none; }

.table { overflow-x: auto; margin: 16px 0; }
table { border-collapse: collapse; font-size: 14px; line-height: 1.5; width: 100%; }
th, td { text-align: left; border-bottom: 1px solid var(--line); vertical-align: top; }
th { padding: 0 20px 6px 0; font-size: 13px; font-weight: 500; color: var(--soft); white-space: nowrap; }
td { padding: 7px 20px 7px 0; }
td:first-child code { white-space: nowrap; }
th:last-child, td:last-child { padding-right: 0; }

.method { font-family: var(--mono); font-weight: 600; color: var(--soft); }
.method-get { color: var(--green); }
.method-post { color: var(--blue); }
.method-put { color: var(--amber); }
.method-patch { color: var(--orange); }
.method-delete { color: var(--red); }

.status { font: 500 13px/1.5 var(--mono); }
.status-2xx { color: var(--green); }
.status-4xx { color: var(--amber); }
.status-5xx { color: var(--red); }
.endpoint-index { list-style: none; margin: 0; padding: 0; }
main .endpoint-index li { max-width: none; margin: 0; }
.endpoint-index li + li { border-top: 1px solid var(--hairline); }
.endpoint-index a { display: block; padding: 9px 14px; color: var(--strong); }
.endpoint-index a:hover { text-decoration: none; background: var(--raised); }
.endpoint-title { display: block; font-size: 14px; font-weight: 500; line-height: 1.45; }
.endpoint-route { display: block; font: 12.5px/1.5 var(--mono); color: var(--soft); overflow-wrap: anywhere; }
.endpoint-route .method { font-size: 12px; }

.area-index h3 { margin: 0 0 8px; }
.area-index h3 span { margin-left: 8px; font-size: 13px; font-weight: 400; color: var(--soft); }
.area-index + .area-index { margin-top: 28px; }
.area-index .endpoint-index { max-width: 1040px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.area-index .endpoint-index li + li { border-top-color: var(--line); }
.area-index .endpoint-index a { display: grid; grid-template-columns: minmax(0, 380px) minmax(0, 1fr); align-items: baseline; column-gap: 20px; padding: 7px 0; }
.area-index .endpoint-index a:hover { background: none; }
.area-index .endpoint-index a:hover .endpoint-title { color: var(--primary); }
.area-index .endpoint-route { order: -1; font-size: 13px; color: var(--strong); }
.area-index .endpoint-title { font-weight: 400; color: var(--text); }

.area-endpoints { margin: 20px 0; background: var(--rail); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
main .area-endpoints-title { max-width: none; margin: 0; padding: 8px 14px; font: 12px/1.5 var(--mono); color: var(--soft); border-bottom: 1px solid var(--line); }
.area-text > :first-child { margin-top: 20px; }
.area-text > p:first-child { margin-top: 0; }

.pager { display: flex; justify-content: space-between; gap: 24px; margin-top: 64px; }
.pager a { display: block; color: var(--strong); font-weight: 500; }
.pager a:hover { color: var(--primary); text-decoration: none; }
.pager span { display: block; color: var(--soft); font-size: 13px; font-weight: 400; }
.pager-next { text-align: right; }

.endpoint { margin-top: 48px; padding-top: 36px; border-top: 1px solid var(--line); }
.endpoint h2 { margin-top: 0; }
.endpoint-details h3 { margin: 28px 0 8px; font-size: 14px; }
.endpoint-details h3 .status { margin-left: 6px; font-size: 12.5px; }
.route { display: inline-flex; flex-wrap: wrap; gap: 0 10px; margin: 0 0 12px; padding: 4px 10px; font: 13.5px/1.6 var(--mono); color: var(--strong); background: var(--rail); border: 1px solid var(--line); border-radius: 6px; overflow-wrap: anywhere; }
.route + p { margin-top: 0; }

.fields { list-style: none; margin: 0; padding: 0; }
main .fields > li { max-width: none; margin: 0; padding: 9px 0; }
.fields > li + li { border-top: 1px solid var(--hairline); }
.endpoint-details > .fields { border-top: 1px solid var(--line); }
.field-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; }
main .field-name { font-size: 13.5px; font-weight: 600; background: none; padding: 0; }
.field-type { font: 12.5px/1.6 var(--mono); color: var(--violet); overflow-wrap: anywhere; }
.literal { color: var(--literal); }
.type-or { font: 12.5px/1.6 var(--mono); color: var(--soft); }
.field-flag { font-size: 12px; color: var(--soft); }
.field-flag.is-required { color: var(--amber); }
.field-description { max-width: 72ch; margin-top: 1px; font-size: 14px; line-height: 1.5; }
.answer-type { margin: 0; }

.fields summary { cursor: pointer; list-style: none; border-radius: 4px; }
.fields summary::-webkit-details-marker { display: none; }
.fields summary::before { content: ""; flex: none; width: 5px; height: 5px; margin: 0 3px 0 2px; border: solid var(--soft); border-width: 0 1.5px 1.5px 0; transform: translateY(-1px) rotate(-45deg); }
.fields details[open] > summary::before { transform: translateY(-2px) rotate(45deg); }
.fields summary:hover, .fields summary:hover .variant-count { color: var(--strong); }
.field-children { margin-top: 5px; }
.field-children > summary { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--soft); }
.fields details:not([open]) > summary > .when-open, .fields details[open] > summary > .when-closed { display: none; }
.field-children > .fields, .variant > .fields { margin-top: 7px; padding: 0 14px; background: var(--rail); border: 1px solid var(--line); border-radius: 8px; }
.variant > summary { display: flex; align-items: center; gap: 6px; }
.variant-label { min-width: 0; }
.variant-count { margin-left: auto; font-size: 12.5px; color: var(--soft); white-space: nowrap; }

dialog.search {
  width: min(600px, calc(100vw - 32px));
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
.search input { padding: 14px 16px; font: inherit; font-size: 16px; color: var(--strong); background: none; border: 0; border-bottom: 1px solid var(--line); outline: none; }
.search input::placeholder { color: var(--soft); }
.search ul { list-style: none; margin: 0; padding: 6px; overflow-y: auto; }
.search a { display: flex; align-items: baseline; gap: 10px; padding: 7px 10px; border-radius: 6px; font-size: 14px; }
.search a:hover, .search a:focus-visible { background: var(--line); text-decoration: none; outline: none; }
.search-title { color: var(--strong); }
.search-detail { font: 12px var(--mono); color: var(--soft); }
.search-detail .method { font-size: 11px; }
.search-context { margin-left: auto; font-size: 12.5px; color: var(--soft); white-space: nowrap; }
.search-empty { margin: 0; padding: 20px 16px; color: var(--soft); }

@media (min-width: 1180px) {
  .row-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: var(--examples-gap); align-items: start; }
  .row-aside { margin-top: 0; }
  .opening { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: var(--examples-gap); align-items: start; }
  .opening-request { position: sticky; top: var(--below-bar); margin-top: 6px; }
}

@media (min-width: 1280px) {
  .endpoint, .area-introduction { display: grid; grid-template-columns: minmax(0, 1fr) var(--examples-width); column-gap: var(--examples-gap); }
  .endpoint { grid-template-rows: auto 1fr; grid-template-areas: "head examples" "details examples"; }
  .area-introduction { grid-template-rows: auto 1fr; grid-template-areas: "title endpoints" "text endpoints"; }
  .area-introduction h1 { grid-area: title; }
  .area-text { grid-area: text; }
  .area-endpoints { grid-area: endpoints; position: sticky; top: var(--below-bar); align-self: start; margin: 8px 0 0; }
  .endpoint-head { grid-area: head; }
  .endpoint-details { grid-area: details; }
  .endpoint-examples { grid-area: examples; position: sticky; top: var(--below-bar); align-self: start; }
  .endpoint-examples .code-tabs { margin: 0; }
}

@media (max-width: 1539px) {
  :root { --examples-width: 440px; --examples-gap: 40px; --page-padding: 40px; }
}

@media (max-width: 860px) {
  :root { --page-padding: 20px; }
  body { display: block; }
  .top-bar { display: flex; height: var(--bar-height); padding-right: 12px; }
  .top-bar-tools { width: auto; margin: 0 0 0 auto; padding: 0; }
  .search-open, .menu-label { width: auto; padding: 6px 10px; font-size: 14px; color: var(--text); background: none; border-radius: 6px; cursor: pointer; }
  .search-open kbd { display: none; }
  .menu-toggle, .menu-label { display: block; }
  .menu-toggle:focus-visible ~ .top-bar .menu-label { outline: 2px solid var(--primary); }
  .menu-toggle:checked ~ .top-bar .menu-label { color: var(--strong); background: var(--raised); }
  .sidebar { display: none; position: fixed; top: var(--bar-height); left: 0; right: 0; z-index: 9; height: auto; max-height: calc(100dvh - var(--bar-height)); padding: 0 20px 24px; border-right: 0; border-bottom: 1px solid var(--line); }
  .menu-toggle:checked ~ .sidebar { display: block; }
  .sidebar h2 { margin-top: 20px; }
  .sidebar li a { padding: 8px 10px; font-size: 15px; }
  .sidebar ul ul a { padding: 6px 8px 6px 12px; font-size: 14px; }
  main { padding-top: 28px; padding-bottom: 64px; }
  main h1 { font-size: 26px; }
  main h2 { font-size: 19px; }
  .row-section { margin-top: 36px; }
  .anchor { opacity: 0.7; }
  .endpoint { margin-top: 40px; padding-top: 32px; }
  .area-index .endpoint-index a { display: block; }
  .area-index .endpoint-title { font-weight: 500; color: var(--strong); }
  .area-index .endpoint-route { font-size: 12.5px; color: var(--soft); }
  .pager { margin-top: 48px; }
}
`
