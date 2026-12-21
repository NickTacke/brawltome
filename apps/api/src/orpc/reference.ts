import type { PublicApiSection } from '@brawltome/foundation'
import { apiKeySecuritySchemeName } from '@brawltome/foundation'
import type { AnyContractRouter } from '@orpc/contract'
import { OpenAPIGenerator } from '@orpc/openapi'
import type { Router } from '@orpc/server'
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'
import { Hono } from 'hono'
import type { OrpcContext } from './context'
import type { JsonObject } from './readable-document'
import { makeReadable } from './readable-document'

export type NamedPublicApiSection = PublicApiSection & { name: string }

const DOCUMENT_PATH = '/docs/openapi.json'

// pinned with its hash, so the page runs exactly the script that was checked
const SCALAR_SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0/dist/browser/standalone.js'
const SCALAR_SCRIPT_INTEGRITY = 'sha384-xe2T/vWpnA8/GyHv6E94/qAF/Ajwj9UzVI2Q5fRon0voFzu5RRIIc+3+XDsFp5zB'

const introduction = [
  'Base URL `https://api.brawltome.app/v1`. JSON over HTTPS, server to server.',
  '',
  '### Quick start',
  '',
  '1. Upload a `.replay` file: `POST /replay-api/parses`. You get a parse, usually `queued`.',
  '2. Poll `GET /replay-api/parses/{id}` every 10 s until `status` is no longer `queued`: `done`, `failed` or',
  '   `expired`. A parse takes under a minute when the queue is quiet.',
  "3. `GET /replay-api/parses/{id}/data`: the match, each player's stats and the events.",
  '4. `GET /replay-api/parses/{id}/timeline`: every step of the match, for a replay player.',
  '5. `GET /replay-api/parses/{id}/art`: where the match art is served, once the file is a BrawlTome match.',
  '',
  'With the packages, the key stays on your server. One route answers the page, and the viewer asks it again on its',
  'own while the replay is read and drawn:',
  '',
  '```ts',
  '// server: npm i @brawltome/api-client',
  "import { createClient } from '@brawltome/api-client'",
  '',
  'const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })',
  '',
  '// GET /replays/:id',
  'export const replay = async (id: string) => Response.json(await brawltome.getReplay(id))',
  '```',
  '',
  '```tsx',
  '// page: npm i @brawltome/replay-viewer',
  "import { ReplayViewer } from '@brawltome/replay-viewer'",
  '',
  "<ReplayViewer src={'/replays/' + parseId} />",
  '```',
  '',
  '`getReplay` reads the parse, the data, the timeline and the art in one call and says where the replay is:',
  '`parsing`, `drawing`, `ready` or `failed` with a reason. `uploadReplay(file)` answers the parse; its `id` is what the route takes.',
  '',
  "Every call throws a `BrawltomeApiError` with a `code` from the endpoint's list, such as `NOT_FOUND` for an unknown",
  "id. Answer the page with the error's `status`, so the viewer says the replay wasn't found or asks again later.",
  '',
  'Packages:',
  '',
  '- [`@brawltome/api-client`](https://www.npmjs.com/package/@brawltome/api-client): typed client for these',
  '  endpoints',
  '- [`@brawltome/replay-viewer`](https://www.npmjs.com/package/@brawltome/replay-viewer): React player for a replay,',
  "  in the game's own art",
  '- [`@brawltome/replay-core`](https://www.npmjs.com/package/@brawltome/replay-core): the timeline helpers the viewer',
  '  uses, for building your own player',
  '',
  '### Authentication',
  '',
  '`Authorization: Bearer bt_<32 alphanumeric>`. Keys are issued per site on request. Keep them server side and',
  'report a leaked key to have it rotated.',
  '',
  '### Errors',
  '',
  '```json',
  '{ "defined": true, "code": "DAILY_LIMIT", "status": 429, "message": "...", "data": { "retryAfterSeconds": 3600 } }',
  '```',
  '',
  '`code` is stable, `message` is for people, `data` depends on the code. Each endpoint lists its codes.',
].join('\n')

// the client and test-request buttons are off: a key never belongs in a browser
const scalarConfiguration = {
  url: DOCUMENT_PATH,
  hideClientButton: true,
  hideTestRequestButton: true,
  showDeveloperTools: 'never',
  documentDownloadType: 'json',
  withDefaultFonts: false,
  telemetry: false,
  agent: { disabled: true },
  mcp: { disabled: true },
}

const referencePage = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>BrawlTome API</title>
  </head>
  <body>
    <div id="app"></div>
    <noscript>This page needs JavaScript. The API is described in <a href="${DOCUMENT_PATH}">openapi.json</a>.</noscript>
    <script src="${SCALAR_SCRIPT_URL}" integrity="${SCALAR_SCRIPT_INTEGRITY}" crossorigin="anonymous"></script>
    <script>Scalar.createApiReference('#app', ${JSON.stringify(scalarConfiguration)})</script>
  </body>
</html>
`

function hasPublicTag(tags: readonly string[] | undefined, sectionNames: ReadonlySet<string>): boolean {
  return tags?.some((tag) => sectionNames.has(tag)) ?? false
}

// only the procedures of a public section, so internal routes stay out of the reference
export async function generatePublicDocument(
  router: Router<AnyContractRouter, OrpcContext>,
  sections: readonly NamedPublicApiSection[],
  serverUrl: string,
): Promise<JsonObject> {
  const generator = new OpenAPIGenerator({
    schemaConverters: [new ZodToJsonSchemaConverter()],
  })

  const sectionNames = new Set(sections.map((section) => section.name))

  const document = await generator.generate(router, {
    info: {
      title: 'BrawlTome API',
      version: '1.0.0',
      description: introduction,
    },
    servers: [{ url: serverUrl }],
    tags: sections.map((section) => ({
      name: section.name,
      'x-displayName': section.title,
      description: section.description,
    })),
    components: {
      securitySchemes: {
        [apiKeySecuritySchemeName]: { type: 'http', scheme: 'bearer' },
      },
    },
    filter: ({ contract }) => hasPublicTag(contract['~orpc'].route.tags, sectionNames),
  })

  return makeReadable(document)
}

export function createReferenceRoutes(options: {
  router: Router<AnyContractRouter, OrpcContext>
  sections: readonly NamedPublicApiSection[]
  serverUrl: string
}): Hono {
  const routes = new Hono()
  let publicDocument: Promise<JsonObject> | undefined

  routes.get('/docs', (c) => c.html(referencePage))

  routes.get(DOCUMENT_PATH, async (c) => {
    // the router never changes while the process runs; a failure isn't kept, so the next request tries again
    publicDocument ??= generatePublicDocument(options.router, options.sections, options.serverUrl).catch(
      (error: unknown) => {
        publicDocument = undefined
        throw error
      },
    )

    return c.json(await publicDocument)
  })

  return routes
}
