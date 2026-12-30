import { OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi'
import {
  desktopLobbyInputSchema,
  desktopLobbySchema,
  desktopUpdateRequiredSchema,
  desktopValhallansSchema,
  desktopVersionHeader,
  desktopVersionSchema,
} from './desktop-v1'
import { z } from './zod'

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
