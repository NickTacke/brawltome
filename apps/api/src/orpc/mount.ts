import type { PublicApiSection } from '@brawltome/foundation'
import { apiKeySecuritySchemeName, internalSecuritySchemeName } from '@brawltome/foundation'
import type { AnyContractRouter } from '@orpc/contract'
import { SmartCoercionPlugin } from '@orpc/json-schema'
import { OpenAPIGenerator } from '@orpc/openapi'
import { OpenAPIHandler } from '@orpc/openapi/fetch'
import type { Router } from '@orpc/server'
import { ORPCError, onError } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { ReadArt } from '../docs/player/example-replay'
import type { OrpcContext, OrpcContextOptions } from './context'
import { createOrpcContext, discordSecuritySchemeName } from './context'
import { followMovedPath } from './moved-paths'
import { createReferenceRoutes } from './reference'

const RPC_PREFIX = '/rpc' as const

// plain HTTP routes of the same router; /v1 is free of the other mounts in serve.ts
export const REST_PREFIX = '/v1' as const

// the largest body an oRPC call needs is a full replay upload, 20 files of up to 2 MiB; bigger ones are refused
// before the form is parsed into memory
const MAX_REQUEST_BYTES = 48 * 1024 * 1024

const openApiGenerator = new OpenAPIGenerator({
  schemaConverters: [new ZodToJsonSchemaConverter()],
})

type MountableRouter = Router<AnyContractRouter, OrpcContext>
type OpenApiDocument = Awaited<ReturnType<typeof openApiGenerator.generate>>

// the router never changes while the process runs, so its document is generated once, on first use
function createOpenApiDocumentReader(router: MountableRouter): () => Promise<OpenApiDocument> {
  let openApiDocument: Promise<OpenApiDocument> | undefined

  return () => {
    openApiDocument ??= openApiGenerator
      .generate(router, {
        info: { title: 'BrawlTome API', version: '1.0.0' },
        components: {
          securitySchemes: {
            [internalSecuritySchemeName]: { type: 'apiKey', in: 'header', name: 'x-internal-secret' },
            [discordSecuritySchemeName]: { type: 'apiKey', in: 'header', name: 'x-discord-internal-secret' },
            [apiKeySecuritySchemeName]: { type: 'http', scheme: 'bearer' },
          },
        },
        // operation paths are relative to where the REST handler is mounted
        servers: [{ url: REST_PREFIX }],
      })
      .catch((error: unknown) => {
        // do not cache a failure: the next request tries again
        openApiDocument = undefined
        throw error
      })

    return openApiDocument
  }
}

function isServerFailure(error: unknown): boolean {
  if (error instanceof ORPCError) {
    return error.status >= 500
  }

  return true
}

function mountHandler(
  routes: Hono,
  prefix: '/rpc' | '/v1',
  handler: RPCHandler<OrpcContext> | OpenAPIHandler<OrpcContext>,
  contextOptions: OrpcContextOptions,
): void {
  routes.use(`${prefix}/*`, async (c, next) => {
    const request = prefix === REST_PREFIX ? followMovedPath(c.req.raw, prefix) : c.req.raw

    const { matched, response } = await handler.handle(request, {
      prefix,
      context: createOrpcContext(request, contextOptions),
    })

    if (!matched) {
      return next()
    }

    return c.newResponse(response.body, response)
  })
}

const unknownArt = { manifestUrl: null, baseUrl: null }
const noArt: ReadArt = async () => unknownArt

// the serve.ts wrapper already covers admission, telemetry and shutdown; this adds the routes behind it
export function createOrpcRoutes(
  options: OrpcContextOptions & {
    router: MountableRouter
    publicSections?: readonly PublicApiSection[]
    // where the match in the docs' player finds its art; without it, at the address stored with that match
    readArt?: ReadArt
  },
): Hono {
  const { telemetry, internalSecret, discordInternalSecret, router, publicSections = [], readArt = noArt } = options
  const routes = new Hono()
  const readOpenApiDocument = createOpenApiDocumentReader(router)

  // the docs play their match with the art they last knew, rather than not at all
  const readDocsArt: ReadArt = async (digest) => {
    try {
      return await readArt(digest)
    } catch (error) {
      telemetry.logger.error('docs.example-art.failed', error)

      return unknownArt
    }
  }

  const logServerFailure = (error: unknown) => {
    // bad input and the like are the caller's problem, not an incident
    if (!isServerFailure(error)) {
      return
    }

    telemetry.logger.error('orpc.request.failed', error)
  }

  const rpcHandler = new RPCHandler(router, { interceptors: [onError(logServerFailure)] })

  const restHandler = new OpenAPIHandler(router, {
    interceptors: [onError(logServerFailure)],
    // path parameters arrive as text; this turns them into the numbers the contract schemas expect
    plugins: [new SmartCoercionPlugin({ schemaConverters: [new ZodToJsonSchemaConverter()] })],
  })

  const contextOptions = { telemetry, internalSecret, discordInternalSecret }

  routes.use(
    '*',
    bodyLimit({
      maxSize: MAX_REQUEST_BYTES,
      onError: (c) => c.json({ code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large' }, 413),
    }),
  )

  mountHandler(routes, RPC_PREFIX, rpcHandler, contextOptions)
  mountHandler(routes, REST_PREFIX, restHandler, contextOptions)

  routes.get('/openapi.json', async (c) => c.json(await readOpenApiDocument()))

  routes.route(
    '/',
    createReferenceRoutes({ router, sections: publicSections, serverUrl: REST_PREFIX, readArt: readDocsArt }),
  )

  return routes
}
