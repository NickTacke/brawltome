import { OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi'
import {
  desktopLinkInputSchema,
  desktopLinkPollSchema,
  desktopLinkStartSchema,
  desktopLinkTokenInputSchema,
  desktopLobbyInputSchema,
  desktopLobbySchema,
  desktopReplayQuerySchema,
  desktopReplaySchema,
  desktopSessionSchema,
  desktopUpdateRequiredSchema,
  desktopValhallansSchema,
  desktopVersionHeader,
  desktopVersionSchema,
} from './desktop-v1'
import { z } from './zod'

const versionHeaders = z.object({ [desktopVersionHeader]: desktopVersionSchema })

// the app's token as `Bearer <token>`. without one that works, these routes answer 401
const signedInHeaders = versionHeaders.extend({ authorization: z.string() })

type RouteConfig = Parameters<OpenAPIRegistry['registerPath']>[0]
type RouteResponse = RouteConfig['responses'][number]

function jsonContent(schema: z.ZodType) {
  return { 'application/json': { schema } }
}

function registerSignInPaths(registry: OpenAPIRegistry, updateRequiredResponse: RouteResponse): void {
  const linkInputSchema = registry.register('DesktopLinkInput', desktopLinkInputSchema)
  const linkStartSchema = registry.register('DesktopLinkStart', desktopLinkStartSchema)
  const linkTokenInputSchema = registry.register('DesktopLinkTokenInput', desktopLinkTokenInputSchema)
  const linkPollSchema = registry.register('DesktopLinkPoll', desktopLinkPollSchema)
  const sessionSchema = registry.register('DesktopSession', desktopSessionSchema)

  registry.registerPath({
    method: 'post',
    path: '/desktop/v1/link',
    operationId: 'postDesktopLink',
    request: { headers: versionHeaders, body: { required: true, content: jsonContent(linkInputSchema) } },
    responses: {
      200: { description: 'The page to approve the sign-in on', content: jsonContent(linkStartSchema) },
      426: updateRequiredResponse,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/desktop/v1/link/token',
    operationId: 'postDesktopLinkToken',
    request: { headers: versionHeaders, body: { required: true, content: jsonContent(linkTokenInputSchema) } },
    responses: {
      200: { description: 'Where the sign-in stands, and once its token', content: jsonContent(linkPollSchema) },
      426: updateRequiredResponse,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/desktop/v1/session',
    operationId: 'getDesktopSession',
    request: { headers: signedInHeaders },
    responses: {
      200: { description: 'The account the app is signed in to', content: jsonContent(sessionSchema) },
      426: updateRequiredResponse,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/desktop/v1/session/sign-out',
    operationId: 'postDesktopSessionSignOut',
    request: { headers: signedInHeaders },
    responses: { 204: { description: 'The token no longer works' }, 426: updateRequiredResponse },
  })
}

function registerReplayPaths(registry: OpenAPIRegistry, updateRequiredResponse: RouteResponse): void {
  const replaySchema = registry.register('DesktopReplay', desktopReplaySchema)
  const replayFile = { 'application/octet-stream': { schema: z.string().meta({ format: 'binary' }) } }

  registry.registerPath({
    method: 'post',
    path: '/desktop/v1/replays',
    operationId: 'postDesktopReplay',
    request: {
      headers: signedInHeaders,
      query: desktopReplayQuerySchema,
      body: { required: true, content: replayFile },
    },
    responses: {
      200: { description: 'What became of the file, also when it was refused', content: jsonContent(replaySchema) },
      426: updateRequiredResponse,
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/desktop/v1/replays/{uploadId}',
    operationId: 'getDesktopReplay',
    request: { headers: signedInHeaders, params: z.object({ uploadId: z.string() }) },
    responses: {
      200: { description: 'Where the upload stands, and once its match', content: jsonContent(replaySchema) },
      426: updateRequiredResponse,
    },
  })
}

export function generateContractOpenApi() {
  const registry = new OpenAPIRegistry()
  const desktopLobbyResponseSchema = registry.register('DesktopLobby', desktopLobbySchema)
  const desktopUpdateRequiredResponseSchema = registry.register('DesktopUpdateRequired', desktopUpdateRequiredSchema)
  const desktopLobbyRequestSchema = registry.register('DesktopLobbyInput', desktopLobbyInputSchema)

  const desktopValhallansResponseSchema = registry.register('DesktopValhallans', desktopValhallansSchema)

  const updateRequiredResponse = {
    description: 'The desktop app is older than the minimum version this API supports',
    content: { 'application/json': { schema: desktopUpdateRequiredResponseSchema } },
  }

  registry.registerPath({
    method: 'get',
    path: '/desktop/v1/valhallans',
    operationId: 'getDesktopValhallans',
    request: { headers: z.object({ [desktopVersionHeader]: desktopVersionSchema }) },
    responses: {
      200: {
        description: 'Everyone the official boards list as Valhallan',
        content: { 'application/json': { schema: desktopValhallansResponseSchema } },
      },
      426: updateRequiredResponse,
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/desktop/v1/lobby',
    operationId: 'postDesktopLobby',
    request: {
      headers: z.object({ [desktopVersionHeader]: desktopVersionSchema }),
      body: { required: true, content: { 'application/json': { schema: desktopLobbyRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Opponent cards for the lobby',
        content: { 'application/json': { schema: desktopLobbyResponseSchema } },
      },
      426: updateRequiredResponse,
    },
  })

  registerSignInPaths(registry, updateRequiredResponse)
  registerReplayPaths(registry, updateRequiredResponse)

  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'BrawlTome Internal Contracts',
      version: '1.0.0',
    },
  })
}

export function serializeContractOpenApi(document: ReturnType<typeof generateContractOpenApi>): string {
  return `${JSON.stringify(sortObject(document), null, 2)}\n`
}

function sortObject(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortObject)
  }

  if (!value || typeof value !== 'object') {
    return value
  }

  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, nested]) => [key, sortObject(nested)]),
  )
}
