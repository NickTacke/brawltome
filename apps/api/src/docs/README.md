# docs

The public docs at `/docs`: plain HTML pages, rendered once from the OpenAPI document and a few markdown files.

- Owns: the pages and their look. `content/start.md` is the guide; the package pages show `packages/*/README.md`
  as they are in this repository; the reference renders the public OpenAPI document.
- Exposes: `createDocsRoutes`, mounted next to `/docs/openapi.json` by `orpc/reference.ts`.
- Depends on: the OpenAPI document it is handed, `marked` for markdown and `shiki` for code, both on the server.
  The pages load nothing from another host.

`script.js` is inlined into every page and adds the copy buttons, the example tabs, the current section in "On this
page" and the search. The pages read and navigate the same without it. A code fence can name its label after the
language: ` ```ts server.ts `.

To change what a page says, edit the markdown it comes from: the guide, a package README, an endpoint's
description in its contract, or a public section's description in its module.
