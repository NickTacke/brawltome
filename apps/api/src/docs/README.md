# docs

The public docs at `/docs`: plain HTML pages, rendered once from the OpenAPI document and a few markdown files.

- Owns: the pages and their look.
  - `/docs`, the overview: `content/overview/` next to the OpenAPI document's own description (base URL,
    authentication, errors, limits, terms) and a list of the API areas.
  - `/docs/guides/replays`: `content/guides/replays.md`.
  - `/docs/reference/<area>`: one page per tag of the OpenAPI document, with the tag's text and its endpoints.
    `/docs/reference` goes to the list of areas on the overview.
  - `/docs/api-client`, `/docs/replay-viewer`, `/docs/replay-core`: a match you can try the package on, how to set it
    up, and the `tasks.md` and `options.md` in `content/<package>/`.
- Exposes: `createDocsRoutes`, mounted next to `/docs/openapi.json` by `orpc/reference.ts`.
- Depends on: the OpenAPI document it is handed, and `readArt`, which says where the art of a replay file's match is
  now. `marked` for markdown and `shiki` for code, both on the server.
  The icons are Solar's (CC BY 4.0), copied into `icons.ts` and credited in each page's source.
  The pages load nothing from another host, but for the match on the package pages: its art comes from
  `art.brawltome.app` or the API's `/match-art` once a reader plays it.
- Depends, for the package pages only, on `@brawltome/replay-viewer`, `@brawltome/replay-core` and React.

A module that adds a public section gets its page, its sidebar entry, its search entries and its place on the
overview with no change here. A new area needs an icon in `areaIcons` in `icons.ts`, or the render fails. A new
operation needs a line in `clientCalls` in `reference.ts` and an answer example in `content/answers/`, cut from a real
answer; the tests fail until both are there and the example fits its contract. The example shows under the request,
its lists cut to their first entries. On a wide screen a long one is cut to the panel's height, with a foot row that
says how many lines there are and opens it.
An endpoint page shows path and query parameters, a `multipart/form-data` or JSON body, the `200` answer and the
errors. A JSON body needs an `example` in the document, which the curl request sends. A required query parameter needs
one too, or the render fails; an optional one is in the curl request only when it has one. In a contract that is
`.meta({ examples: ['1,2,3'] })`, a text or number as it goes into the address. An endpoint with another success
status needs `reference.ts` to learn it first.

The guide and the lower part of the overview put text and code side by side (`rows.ts`): text starts a row, and the
pictures and code fences after it sit next to it. Several fences after one text become tabs, a `json` fence stays
its own block under them. A fence can name its label after the language: ` ```ts server.ts `. A fence named
` ```embed areas ` stands for a part made in code, here the list of areas. A table ends the row and takes one
of its own, wider than the text. On a wide screen the code stays in view while a long text scrolls past. In a guide,
the sections before the first `---` line are numbered steps.

A package page (`client-page.ts`, `viewer-page.ts`, `core-page.ts`) has four parts, split by lines, which
`package-page.ts` puts together. The title, the lead under it and the code under "Set it up" are cut from the
package's README (`readme-sections.ts`), so a new code block in its Install or Example needs a label there, or the
render fails. The lead is the first line of the README's text.

"What do you want to do?" (`tasks.ts`) is a list of tasks: a sentence, then code, with its result beside it: a
picture, or a fence labelled `Console` with what it prints. The script shows one at a time; without it they stand
under each other. The search finds a task, and a link to one picks it.

"Every option" or "Every call" (`options.ts`) is one line of code and a few words for each prop, call, error code and
colour. In `options.md` the words follow `//` on the code's own line; a line without them only completes the code and
isn't shown. The `---` line starts the second column. The search finds a group by its name and by the options in it.
Types, defaults and exceptions stay in the README, which the page links to. A test fails when the README has a prop,
call, code or colour the page doesn't show.

The match on them (`player/`) is a React component drawn on the server over a still: `Player.tsx` for the viewer,
`Inspector.tsx` for the core, `ReplayStates.tsx` for the client. The browser gets the same component as
`/docs/player/<hash>.js`, which `bundle.ts` builds from source with `Bun.build` when the pages are first rendered, so
the image needs no build step. What the server worked out for a component is JSON on the page next to it.

The match, about 13 MB with its art, loads on the first click. It is the viewer demo's 1v1 with stand-in names, and
`firstStep` in `settings.ts` has to be the step of the `viewer` still. Its art moves whenever the match is drawn again,
so `example-replay.ts` looks the address up by the digest of the replay file. The first play keeps the match for good
(`serve.ts`), or its art would go once nobody played it for 90 days. A new match must still have its data then, and also
needs its digest there, new steps in `moments`, a new `slot`, `platform` and `step` in `calls.ts`, and new KOs in the
client's `tasks.md`.

The code beside the viewer says what a page would write to get it as it is set, with only what differs from the
defaults. Beside the core it is one of its calls and what that answers at the step on screen (`calls.ts`), and beside
the client what `getReplay` answers in each state (`replay-states.ts`), with the viewer showing that answer.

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

On a phone the logo and search become a bar across the top, and the sidebar a menu the bar opens with a checkbox, so
it works without script. The logo is the site's own, scaled down in `assets/` and served at `/docs/logo.png`. The tab
icon is the site's too, at `/docs/favicon.ico`, and so is the typeface, Golos Text (SIL OFL,
`assets/golos-text-OFL.txt`), served under `/docs/fonts/`. Code keeps the system monospace.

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
