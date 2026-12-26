import type { PublicApiSection } from '@brawltome/foundation'
import { apiKeySecuritySchemeName } from '@brawltome/foundation'
import type { AnyContractRouter } from '@orpc/contract'
import { OpenAPIGenerator } from '@orpc/openapi'
import type { Router } from '@orpc/server'
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'
import { Hono } from 'hono'
import type { ReadArt } from '../docs/player/example-replay'
import { createDocsRoutes } from '../docs/routes'
import type { OrpcContext } from './context'
import type { JsonObject } from './readable-document'
import { makeReadable } from './readable-document'

const DOCUMENT_PATH = '/docs/openapi.json'

const PUBLIC_BASE_URL = 'https://api.brawltome.app/v1'

const ACCOUNT_URL = 'https://brawltome.app/account'

const DISCORD_URL = 'https://discord.gg/ft5CJyjkkS'

// what holds for every area; the docs overview shows it under its opening text
const introduction = [
  '## Base URL',
  '',
  `\`${PUBLIC_BASE_URL}\``,
  '',
  'v1 only gets additions: new fields and values can appear, existing ones stay.',
  '',
  '## Authentication',
  '',
  '`Authorization: Bearer bt_<32 letters and digits>`. Make a key on your',
  `[account page](${ACCOUNT_URL}), up to five. Leaked one? Delete it there and it stops working at once.`,
  '',
  '## Errors',
  '',
  '```json Error',
  '{',
  '  "defined": true,',
  '  "code": "RATE_LIMITED",',
  '  "status": 429,',
  '  "message": "Too many requests; try again later",',
  '  "data": { "retryAfterSeconds": 60 }',
  '}',
  '```',
  '',
  '`code` is stable, `message` is for people, `data` depends on the code. Each endpoint lists its codes.',
  '',
  '## Limits',
  '',
  '100 requests per 15 minutes, shared by all your keys and every area. Over it a call answers 429 `RATE_LIMITED`; retry',
  `after \`data.retryAfterSeconds\`. Need more? Ask on [Discord](${DISCORD_URL}).`,
  '',
  '## Terms',
  '',
  '- Use the data for free in your own app, site or bot',
  '- Store copies if you like, but show how old the data is',
  '- Show a visible link to [brawltome.app](https://brawltome.app)',
  "- Don't resell the data or offer it as your own API",
  `- Your project makes money? Ask first on [Discord](${DISCORD_URL}). The data comes from Brawlhalla, so we can't`,
  "  promise it's allowed",
  '- Send a replay as `private` only when a player asks for it',
  '- Keep your key on your own server, not inside an app people download',
  '- Limits and access can change or stop, and there are no guarantees',
].join('\n')

function hasPublicTag(tags: readonly string[] | undefined, sectionNames: ReadonlySet<string>): boolean {
  return tags?.some((tag) => sectionNames.has(tag)) ?? false
}

// only the procedures of a public section, so internal routes stay out of the reference
export async function generatePublicDocument(
  router: Router<AnyContractRouter, OrpcContext>,
  sections: readonly PublicApiSection[],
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
  sections: readonly PublicApiSection[]
  serverUrl: string
  readArt: ReadArt
}): Hono {
  const routes = new Hono()
  let publicDocument: Promise<JsonObject> | undefined

  // the router never changes while the process runs; a failure isn't kept, so the next request tries again
  function readPublicDocument(): Promise<JsonObject> {
    publicDocument ??= generatePublicDocument(options.router, options.sections, options.serverUrl).catch(
      (error: unknown) => {
        publicDocument = undefined
        throw error
      },
    )

    return publicDocument
  }

  routes.get(DOCUMENT_PATH, async (c) => c.json(await readPublicDocument()))

  routes.route(
    '/',
    createDocsRoutes({
      readDocument: readPublicDocument,
      baseUrl: PUBLIC_BASE_URL,
      readArt: options.readArt,
    }),
  )

  return routes
}
