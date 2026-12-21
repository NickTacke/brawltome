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
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --sidebar-width: 264px;
  --bar-height: 52px;
  --examples-width: 540px;
  --examples-gap: 56px;
  --code-foreground: var(--text);
  --code-background: transparent;
  --code-token-comment: var(--soft);
  --code-token-keyword: hsl(212 80% 72%);
  --code-token-string: hsl(150 35% 68%);
  --code-token-string-expression: hsl(150 35% 68%);
  --code-token-constant: hsl(35 70% 70%);
  --code-token-function: var(--strong);
  --code-token-parameter: var(--text);
  --code-token-punctuation: var(--soft);
  --code-token-link: var(--primary);
  color-scheme: dark;
}

* { box-sizing: border-box; }
[hidden] { display: none !important; }

html { background: var(--ink); color: var(--text); -webkit-font-smoothing: antialiased; scroll-padding-top: 32px; }

body {
  margin: 0;
  font: 15px/1.65 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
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

.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  padding: 24px 20px 40px;
  background: var(--rail);
  border-right: 1px solid var(--line);
}

.sidebar-bar { display: flex; flex-direction: column; gap: 18px; margin-bottom: 4px; }
.brand { color: var(--strong); font-weight: 600; font-size: 16px; }
.brand:hover { text-decoration: none; }

.search-open {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 6px 8px 6px 12px;
  font-size: 14px;
  color: var(--soft);
  background: var(--ink);
  border: 1px solid var(--line);
  border-radius: 8px;
}
.search-open:hover { color: var(--strong); }

.menu-toggle { position: absolute; opacity: 0; pointer-events: none; }
.menu-toggle, .menu-label { display: none; }

.sidebar h2 { font-size: 12px; font-weight: 600; color: var(--soft); text-transform: uppercase; letter-spacing: 0.06em; margin: 28px 0 6px; }
.sidebar ul { list-style: none; margin: 0; padding: 0; }
.sidebar li a { display: block; padding: 5px 10px; margin: 0 -10px; border-radius: 6px; color: var(--text); font-size: 14px; line-height: 1.45; }
.sidebar li a:hover { background: var(--raised); text-decoration: none; }
.sidebar li a[aria-current="page"] { background: var(--raised); color: var(--strong); font-weight: 500; }
.sidebar ul ul { margin: 2px 0 0; }
.sidebar ul ul a { padding-left: 22px; color: var(--soft); font-size: 13.5px; }
.sidebar ul ul a[aria-current="location"] { color: var(--strong); }

.page { display: grid; grid-template-columns: minmax(0, 760px) 200px; justify-content: center; gap: 72px; padding: 56px 48px 96px; }
.page-reference { grid-template-columns: minmax(0, 1280px) 200px; gap: 64px; }

.toc { position: sticky; top: 56px; align-self: start; max-height: calc(100vh - 112px); overflow-y: auto; font-size: 13px; line-height: 1.45; }
.toc p { color: var(--strong); margin: 0 0 10px; font-weight: 600; }
.toc ul { list-style: none; margin: 0; padding: 0; }
.toc a { display: block; padding: 4px 0; color: var(--soft); }
.toc a:hover { color: var(--strong); text-decoration: none; }
.toc a[aria-current="location"] { color: var(--primary); }

main h1 { color: var(--strong); font-size: 34px; font-weight: 650; line-height: 1.15; margin: 0 0 16px; letter-spacing: -0.02em; overflow-wrap: anywhere; }
main h2 { color: var(--strong); font-size: 22px; font-weight: 600; line-height: 1.3; margin: 56px 0 12px; letter-spacing: -0.01em; }
main h3 { color: var(--strong); font-size: 16px; font-weight: 600; line-height: 1.4; margin: 36px 0 8px; }
main h1 + p { max-width: 64ch; font-size: 17px; line-height: 1.6; }
main p, main li { max-width: 72ch; overflow-wrap: break-word; }
main p { margin: 14px 0; }
main ul, main ol { padding-left: 22px; margin: 14px 0; }
main li { margin: 6px 0; }
main li::marker { color: var(--soft); }
main strong { color: var(--strong); font-weight: 600; }

.anchor { margin-left: 4px; color: var(--soft); font-weight: 400; opacity: 0; }
.anchor:hover { color: var(--primary); text-decoration: none; }
h2:hover .anchor, h3:hover .anchor, .anchor:focus-visible { opacity: 1; }

main code { font-family: var(--mono); font-size: 0.86em; color: var(--strong); background: var(--raised); padding: 1px 5px; border-radius: 4px; }
main a code { color: var(--primary); }

.code-block { margin: 20px 0; background: var(--rail); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.code-head { display: flex; align-items: center; justify-content: space-between; min-height: 36px; padding: 0 8px 0 16px; border-bottom: 1px solid var(--line); }
.code-label { font: 12px var(--mono); color: var(--soft); }
.copy, .code-tabs-bar button { padding: 3px 8px; font-size: 12px; line-height: 1.5; color: var(--soft); border-radius: 6px; }
.copy:hover, .code-tabs-bar button:hover { color: var(--strong); background: var(--raised); }
pre.code { margin: 0; padding: 14px 16px; overflow-x: auto; font: 13px/1.65 var(--mono); tab-size: 2; }
pre.code:focus-visible { outline-offset: -2px; }
pre.code code { background: none; padding: 0; font-size: inherit; color: inherit; }

.code-tabs { margin: 20px 0; }
.code-tabs .code-block { margin: 0; }
.code-tabs .code-block + .code-block { margin-top: 12px; }
.code-tabs.is-tabbed { position: relative; background: var(--rail); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.code-tabs-bar { display: flex; align-items: center; gap: 2px; min-height: 36px; padding: 0 8px; border-bottom: 1px solid var(--line); }
.code-tabs-bar button { font-family: var(--mono); }
.code-tabs-bar button[aria-pressed="true"] { color: var(--strong); background: var(--raised); }
.code-tabs.is-tabbed .code-block { margin: 0; background: none; border: 0; border-radius: 0; }
.is-tabbed .code-head { position: absolute; top: 0; right: 0; border: 0; }
.is-tabbed .code-label { display: none; }

.table { overflow-x: auto; margin: 20px 0; }
table { border-collapse: collapse; font-size: 14px; line-height: 1.55; width: 100%; }
th, td { text-align: left; border-bottom: 1px solid var(--line); vertical-align: top; }
th { padding: 0 20px 8px 0; font-size: 13px; font-weight: 500; color: var(--soft); white-space: nowrap; }
td { padding: 10px 20px 10px 0; }
td:first-child code { white-space: nowrap; }
th:last-child, td:last-child { padding-right: 0; }

.pager { display: flex; justify-content: space-between; gap: 24px; margin-top: 88px; padding-top: 24px; border-top: 1px solid var(--line); }
.pager a { display: block; color: var(--strong); font-weight: 500; }
.pager a:hover { color: var(--primary); text-decoration: none; }
.pager span { display: block; color: var(--soft); font-size: 13px; font-weight: 400; }
.pager-next { text-align: right; }

.endpoint { margin-top: 72px; padding-top: 56px; border-top: 1px solid var(--line); }
.endpoint h2 { margin-top: 0; }
.endpoint-details h3 { margin: 40px 0 12px; }
.route { margin: 0 0 16px; font: 14px/1.6 var(--mono); color: var(--strong); overflow-wrap: anywhere; }
.method { margin-right: 6px; color: var(--soft); font-weight: 600; }

.fields { list-style: none; margin: 0; padding: 0; }
main .fields > li { max-width: none; margin: 0; padding: 12px 0; border-top: 1px solid var(--line); }
.field-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
main .field-name { font-size: 13.5px; font-weight: 600; background: none; padding: 0; }
.field-type { font: 12.5px/1.6 var(--mono); color: var(--soft); overflow-wrap: anywhere; }
.field-optional { font-size: 12.5px; color: var(--soft); }
.field-description { max-width: 68ch; margin-top: 4px; font-size: 14px; line-height: 1.6; }

.fields summary { cursor: pointer; list-style: none; }
.fields summary::-webkit-details-marker { display: none; }
.fields summary::before { content: "+"; display: inline-block; width: 16px; font-family: var(--mono); color: var(--soft); }
.fields details[open] > summary::before { content: "\\2212"; }
.field-children { margin-top: 10px; }
.field-children > summary { display: inline-block; padding: 2px 12px 2px 8px; font-size: 13px; color: var(--text); border: 1px solid var(--line); border-radius: 6px; }
.field-children > summary:hover { color: var(--strong); background: var(--raised); }
.field-children > .fields, .variant > .fields { margin: 10px 0 0 7px; padding-left: 18px; border-left: 1px solid var(--line); }
.field-children > .fields > li:first-child, .variant > .fields > li:first-child { border-top: 0; padding-top: 4px; }
.field-children > .fields > li:last-child, .variant > .fields > li:last-child { padding-bottom: 4px; }
p.field-type { margin: 0; }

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
.search-context { margin-left: auto; font-size: 12.5px; color: var(--soft); white-space: nowrap; }
.search-empty { margin: 0; padding: 20px 16px; color: var(--soft); }

@media (min-width: 1280px) {
  .reference-introduction { max-width: calc(100% - var(--examples-width) - var(--examples-gap)); }
  .endpoint {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--examples-width);
    grid-template-rows: auto 1fr;
    grid-template-areas: "head examples" "details examples";
    column-gap: var(--examples-gap);
  }
  .endpoint-head { grid-area: head; }
  .endpoint-details { grid-area: details; }
  .endpoint-examples { grid-area: examples; position: sticky; top: 32px; align-self: start; }
  .endpoint-examples .code-tabs { margin: 0; }
}

@media (max-width: 1899px) {
  .page-reference { grid-template-columns: minmax(0, 1280px); }
  .page-reference .toc { display: none; }
}

@media (max-width: 1539px) {
  :root { --examples-width: 440px; --examples-gap: 48px; }
}

@media (max-width: 1279px) {
  .page-reference { grid-template-columns: minmax(0, 760px); }
}

@media (max-width: 1200px) {
  .page { grid-template-columns: minmax(0, 760px); }
  .toc { display: none; }
}

@media (max-width: 860px) {
  html { scroll-padding-top: calc(var(--bar-height) + 20px); }
  body { display: block; }
  .sidebar { z-index: 10; height: auto; padding: 0; overflow: visible; border-right: 0; border-bottom: 1px solid var(--line); }
  .sidebar-bar { flex-direction: row; align-items: center; gap: 4px; height: var(--bar-height); margin: 0; padding: 0 12px 0 20px; }
  .brand { margin-right: auto; }
  .search-open, .menu-label { width: auto; padding: 6px 10px; font-size: 14px; color: var(--text); background: none; border: 0; border-radius: 6px; cursor: pointer; }
  .search-open kbd { display: none; }
  .menu-toggle, .menu-label { display: block; }
  .menu-toggle:focus-visible ~ .sidebar-bar .menu-label { outline: 2px solid var(--primary); }
  .menu-toggle:checked ~ .sidebar-bar .menu-label { color: var(--strong); background: var(--raised); }
  .sidebar nav { display: none; max-height: calc(100dvh - var(--bar-height)); padding: 0 20px 24px; overflow-y: auto; border-top: 1px solid var(--line); }
  .menu-toggle:checked ~ nav { display: block; }
  .sidebar h2 { margin-top: 20px; }
  .sidebar li a { padding: 8px 10px; font-size: 15px; }
  .page { padding: 32px 20px 72px; }
  main h1 { font-size: 28px; }
  main h2 { font-size: 20px; margin-top: 44px; }
  .anchor { opacity: 0.7; }
  .endpoint { margin-top: 56px; padding-top: 40px; }
  .pager { margin-top: 64px; }
}
`
