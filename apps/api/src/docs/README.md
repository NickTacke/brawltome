# docs

The public docs at `/docs`: plain HTML pages, rendered once from the OpenAPI document and a few markdown files.

- Owns: the pages and their look.
  - `/docs`, the overview: `content/overview/` next to the OpenAPI document's own description (base URL,
    authentication, errors, limits) and a list of the API areas.
  - `/docs/guides/replays`: `content/guides/replays.md`.
  - `/docs/reference/<area>`: one page per tag of the OpenAPI document, with the tag's text and its endpoints.
    `/docs/reference` goes to the only area, or to the list on the overview once there are more.
  - `/docs/api-client`: `packages/api-client/README.md` as it is in this repository.
  - `/docs/replay-viewer`, `/docs/replay-core`: a match you can try the package on, how to set it up, and the
    `tasks.md` and `options.md` in `content/<package>/`.
- Exposes: `createDocsRoutes`, mounted next to `/docs/openapi.json` by `orpc/reference.ts`.
- Depends on: the OpenAPI document it is handed, `marked` for markdown, `shiki` for code, both on the server.
  The icons are Solar's (CC BY 4.0), copied into `icons.ts` and credited in each page's source.
  The pages load nothing from another host, but for the match on those two package pages: its art comes from
  `art.brawltome.app` once a reader plays it.
- Depends, for those two pages only, on `@brawltome/replay-viewer`, `@brawltome/replay-core` and React.

A module that adds a public section gets its page, its sidebar entry, its search entries and its place on the
overview with no change here. A new area needs an icon in `areaIcons` in `icons.ts`, or the render fails. A new
operation needs a line in `clientCalls` in `reference.ts` and an answer example in `content/answers/`, cut from a real
answer; the tests fail until both are there and the example fits its contract. The example shows under the request,
its lists cut to their first entries. On a wide screen a long one is cut to the panel's height, with a foot row that
says how many lines there are and opens it.
An endpoint page shows path parameters, a `multipart/form-data` body, the `200` answer and the errors: what the
replay endpoints use. An endpoint with query parameters, a JSON body or another success status needs
`reference.ts` to learn it first.

The guide and the lower part of the overview put text and code side by side (`rows.ts`): text starts a row, and the
pictures and code fences after it sit next to it. Several fences after one text become tabs, a `json` fence stays
its own block under them. A fence can name its label after the language: ` ```ts server.ts `. A fence named
` ```embed areas ` stands for a part made in code, here the list of areas. A table ends the row and takes one of its own, wider than
the text. On a wide screen the code stays in view while a long text scrolls past. In a guide, the sections before the
first `---` line are numbered steps.

The viewer's and the core's page (`viewer-page.ts`, `core-page.ts`) have four parts, split by lines, which
`package-page.ts` puts together. The title, the lead under it and the code under
"Set it up" are cut from the package's README (`readme-sections.ts`), so a new code block in its Install or Example
needs a label there, or the render fails.

"What do you want to do?" (`tasks.ts`) is a list of tasks: a sentence, then code with a picture of the result
or whatever else shows it best. The script shows one at a time; without it they stand under each other. The search
finds a task, and a link to one picks it.

"Every option", or "Every call" on the core's page (`options.ts`), is one line of code and a few words for each prop, call and colour. In
`options.md` the words follow `//` on the code's own line; a line without them only completes the code and isn't
shown. The `---` line starts the second column. The search finds a group by its name and by the options in it. Types,
defaults and exceptions stay in the README, which the page links to. A test fails when the README has a prop, call or
colour the page doesn't show.

The match on them (`player/`) is a React component drawn on the server over a still: `Player.tsx` for the viewer,
`Inspector.tsx` for the core. The browser gets the same component as `/docs/player/<hash>.js`, which `bundle.ts` builds from source with `Bun.build` when the pages are first
rendered, so the image needs no build step. The match, about 13 MB with its art, loads on the first click. It is the
viewer demo's 1v1 with stand-in names, and `firstStep` in `settings.ts` has to be the step of the `viewer` still. A
new match also needs new steps in `moments`, and a new `slot`, `platform` and `step` in `calls.ts`. The code beside the viewer says what a page would write to get it as it
is set, with only what differs from the defaults. The code beside the core is one of its calls and what it answers at
the step on screen (`calls.ts`); the answers shown before the match loads are worked out on the server.

A table with Call over its first column is a list of things to look up (`entry-table.ts`): the call on the left, what
it does on the right.

A package page is mostly text and tables, so it uses section rows (`readme` in the styles): each `##` and `###`
heading starts a row, with its text in a narrow column and its tables and code stacked in a wide one. Text that
follows a table or code starts the next row; right after a heading's own table or code it joins that heading instead,
unless it ends in a colon and so introduces what comes next. A heading with no text puts its table or code under it, across the page;
a section with only text puts that text in the wide column. A table with three or more pictures in a row takes the
page's width too, under the section's text. On a wide screen the text stays in view instead of the
code; below 1440px the row is one column.

Pictures are stills of the replay viewer, in `assets/stills/` with their sizes in `stills.json`, served under
`/docs/stills/`. `packages/replay-viewer/demo/scripts/take-stills.ts` takes them; that package's `CONTRIBUTING.md`
says how. A page names one by its full address, `https://api.brawltome.app/docs/stills/<name>.webp`, so a README
shows it on npm too; here it loads from this host (`stills.ts`), and a name without a still fails the render. A
picture on a line of its own sits beside the text before it. Several go in a table: names in the head, pictures in the
first row, what they show under them.

Colour says what a thing is, and nothing else is coloured: the HTTP method (`method.ts`, the same in the sidebar,
headings, endpoint lists and search), a status code by its class, and in a field list a literal value and `required`.
The colours are the variables at the top of `styles.ts`. Code panels, rows and inline code are drawn quiet, with
`--hairline`, so the code and the names are the loudest things on a page.

A field list (`schema.ts`) is one row per field: name, type, then `required`, `optional` or `nullable`. A request
marks what it needs; an answer only marks what may be missing. A nested object or union opens in place under its
field. Where a list has room (a container query, so each nested list decides for itself), the name and type take one
column and the description the next, so the names scan down the page.

The sidebar sits on a darker rail, split from the page by one line; the page runs to the window's edges.

The sidebar starts with the logo and the search field on one row, both `--control-height` tall with the bar's 16px
around them, then lists the pages. Every page has an icon: a compass for the overview, a book for a guide, a box for a
package, and for an API area one for what it is about (`icons.ts`). The packages and the OpenAPI document sit at the
bottom while there is room, and follow the list of areas when it fills the sidebar. Sections show only for the page
you are on, hanging off a line under its icon.

On a phone the logo and search become a bar across the top, and the sidebar a menu the bar opens with a checkbox,
so it works without script. The logo is the site's own, scaled down in `assets/` and served at `/docs/logo.png`, and
so is the typeface, Golos Text (SIL OFL, `assets/golos-text-OFL.txt`), served under `/docs/fonts/`. Code keeps the
system monospace.

An area page opens with the area's text next to a box of its endpoints: title, then method and path. The overview
lists the same endpoints as rows under each area. Both come from `renderEndpointIndex` in `areas.ts`.

Sizes come from two scales at the top of `styles.ts`, and a rule uses those instead of a pixel value of its own.
Type: `--text-title` 28, `--text-heading` 20, `--text-subheading` 16, `--text-body` 15, `--text-small` 14,
`--text-meta` 13, and for code `--mono-code` 13, `--mono-small` 12, `--mono-micro` 11, each on a line height of 36,
28, 24 or 20. Space: `--space-4` to `--space-64` (4, 8, 12, 16, 24, 32, 48, 64). A heading has more room above it
than below, and its bottom margin alone sets the gap to what follows. The page title and the panel next to it line up
`--page-top` from the top, and every page starts on the same left edge.

`script.js` is inlined into every page and adds the copy buttons, the tabs, the task list, the current section in the
sidebar and the search. The pages read and navigate the same without it. A copy button swaps its icon for a tick, or a
warning when copying fails, from the `icon-*` templates in the page, so the script draws no icons of its own.

Controls carry an icon where it says what they do: the search marks an endpoint by its method, a page by its icon
and a section by a hash, and the pager points its arrow the way the link goes.

To change what a page says, edit the markdown it comes from: the overview, the guide, a package README, an
endpoint's description in its contract, or a public section's description in its module.
