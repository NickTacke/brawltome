import { slugify } from './markdown'
import type { Schema } from './schema'

export type Parameter = {
  name: string
  in: string
  required?: boolean
  description?: string
  example?: unknown
  schema: Schema
}

export type Content = Record<string, { schema: Schema; example?: unknown }>

export type Response = { description?: string; headers?: Record<string, unknown>; content?: Content }

export type Operation = {
  operationId: string
  summary?: string
  description?: string
  tags?: string[]
  parameters?: Parameter[]
  requestBody?: { content: Content }
  responses: Record<string, Response>
}

export type Tag = { name: string; description?: string; 'x-displayName'?: string }

export type OpenApiDocument = {
  info: { description?: string }
  servers?: Array<{ url: string }>
  tags?: Tag[]
  paths: Record<string, Record<string, Operation>>
}

export type Endpoint = { method: string; path: string; operation: Operation; id: string; title: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// the document comes in as plain JSON; a renamed top-level field fails here, not halfway through a page
export function isOpenApiDocument(value: unknown): value is OpenApiDocument {
  return isRecord(value) && isRecord(value.info) && isRecord(value.paths)
}

export function listEndpoints(document: OpenApiDocument): Endpoint[] {
  return Object.entries(document.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => {
      const title = operation.summary ?? `${method.toUpperCase()} ${path}`

      return { method: method.toUpperCase(), path, operation, id: slugify(title), title }
    }),
  )
}
