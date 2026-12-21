import type { Heading, MarkdownRenderer } from './markdown'
import { escapeHtml, renderHeading, slugify } from './markdown'
import type { InlineRenderer, Schema } from './schema'
import { renderFields, renderSchema } from './schema'

type Parameter = { name: string; in: string; required?: boolean; description?: string; schema: Schema }

type Content = Record<string, { schema: Schema }>

type Response = { description?: string; headers?: Record<string, unknown>; content?: Content }

export type Operation = {
  operationId: string
  summary?: string
  description?: string
  tags?: string[]
  parameters?: Parameter[]
  requestBody?: { content: Content }
  responses: Record<string, Response>
}

export type OpenApiDocument = {
  info: { description?: string }
  servers?: Array<{ url: string }>
  tags?: Array<{ name: string; description?: string; 'x-displayName'?: string }>
  paths: Record<string, Record<string, Operation>>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// the document comes in as plain JSON; a renamed top-level field fails here, not halfway through a page
export function isOpenApiDocument(value: unknown): value is OpenApiDocument {
  return isRecord(value) && isRecord(value.info) && isRecord(value.paths)
}

export type Endpoint = { method: string; path: string; operation: Operation; id: string }

type ErrorCode = { status: string; code: string; message: string; dataFields: string[] }

// how each endpoint reads with @brawltome/api-client; a test checks every public operation has one
export const clientCalls: Record<string, string> = {
  'replayApi.submit': "const parse = await brawltome.uploadReplay(await readFile('match.replay'), 'match.replay')",
  'replayApi.parse': 'const parse = await brawltome.getParse(id)',
  'replayApi.data': 'const data = await brawltome.getData(id)',
  'replayApi.timeline': 'const timeline = await brawltome.getTimeline(id)',
  'replayApi.art': 'const art = await brawltome.getArt(id)',
}

export function listEndpoints(document: OpenApiDocument): Endpoint[] {
  return Object.entries(document.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => ({
      method: method.toUpperCase(),
      path,
      operation,
      id: slugify(operation.summary ?? `${method} ${path}`),
    })),
  )
}

function listErrorCodes(responses: Record<string, Response>): ErrorCode[] {
  return Object.entries(responses).flatMap(([status, response]) => {
    if (status.startsWith('2')) {
      return []
    }

    const schema = response.content?.['application/json']?.schema
    const variants = schema?.oneOf ?? (schema ? [schema] : [])

    return variants.flatMap((variant) => {
      const code = variant.properties?.code?.const
      const message = variant.properties?.message?.default
      const dataFields = Object.keys(variant.properties?.data?.properties ?? {})

      if (typeof code !== 'string') {
        return []
      }

      return [{ status, code, message: typeof message === 'string' ? message : '', dataFields }]
    })
  })
}

function renderCurl(endpoint: Endpoint, baseUrl: string): string {
  const url = `${baseUrl}${endpoint.path.replaceAll(/\{(\w+)\}/g, (_, name: string) => `$${name.toUpperCase()}`)}`
  const lines = [`curl ${endpoint.method === 'GET' ? '' : `-X ${endpoint.method} `}${url} \\`]
  const isUpload = endpoint.operation.requestBody?.content['multipart/form-data'] !== undefined
  const isCompressed = endpoint.operation.responses['200']?.headers?.['content-encoding'] !== undefined

  lines.push(`  -H "Authorization: Bearer $BRAWLTOME_KEY"${isUpload || isCompressed ? ' \\' : ''}`)

  if (isCompressed) {
    lines.push('  --compressed')
  }

  if (isUpload) {
    lines.push('  -F file=@match.replay')
  }

  return lines.join('\n')
}

function renderParameters(allParameters: Parameter[], inline: InlineRenderer): string {
  const parameters = allParameters.filter((parameter) => parameter.in === 'path')

  if (parameters.length === 0) {
    return ''
  }

  const fields: Schema = {
    properties: Object.fromEntries(
      parameters.map((parameter) => [
        parameter.name,
        { ...parameter.schema, description: parameter.description ?? parameter.schema.description },
      ]),
    ),
    required: parameters.filter((parameter) => parameter.required).map((parameter) => parameter.name),
  }

  return `<h3>Path parameters</h3>${renderFields(fields, inline)}`
}

function renderRequestBody(operation: Operation, inline: InlineRenderer): string {
  const form = operation.requestBody?.content['multipart/form-data']?.schema

  if (!form) {
    return ''
  }

  return `<h3>Form fields</h3>${renderFields(form, inline)}`
}

function renderResponse(operation: Operation, inline: InlineRenderer): string {
  const schema = operation.responses['200']?.content?.['application/json']?.schema

  if (!schema) {
    return ''
  }

  return `<h3>Answer</h3>${renderSchema(schema, inline)}`
}

// error messages are plain text, such as "Bearer <key>", so they're escaped rather than read as markdown
function renderErrorRow(error: ErrorCode): string {
  const data = error.dataFields.map((field) => `<code>${escapeHtml(field)}</code>`).join(', ')
  const dataNote = data === '' ? '' : `. Has ${data}`

  return `<tr><td>${error.status}</td><td><code>${escapeHtml(error.code)}</code></td><td>${escapeHtml(error.message)}${dataNote}</td></tr>`
}

function renderErrors(operation: Operation): string {
  const rows = listErrorCodes(operation.responses).map(renderErrorRow)

  return `<h3>Errors</h3><div class="table"><table><thead><tr><th>Status</th><th>Code</th><th>When</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
}

// both examples are on the page; the script turns them into tabs
function renderExamples(endpoint: Endpoint, baseUrl: string, markdown: MarkdownRenderer): string {
  const clientCall = clientCalls[endpoint.operation.operationId]
  const curl = markdown(['```sh curl', renderCurl(endpoint, baseUrl), '```'].join('\n')).html
  const client = clientCall ? markdown(['```ts api-client', clientCall, '```'].join('\n')).html : ''

  return `<div class="endpoint-examples"><div class="code-tabs">${curl}${client}</div></div>`
}

function renderEndpoint(
  endpoint: Endpoint,
  baseUrl: string,
  markdown: MarkdownRenderer,
  inline: InlineRenderer,
): string {
  const { operation } = endpoint
  const title = escapeHtml(operation.summary ?? endpoint.path)

  return `<section class="endpoint">
<div class="endpoint-head">
${renderHeading(2, endpoint.id, title)}
<p class="route"><span class="method">${endpoint.method}</span> ${escapeHtml(endpoint.path)}</p>
${markdown(operation.description ?? '').html}
</div>
${renderExamples(endpoint, baseUrl, markdown)}
<div class="endpoint-details">
${renderParameters(operation.parameters ?? [], inline)}
${renderRequestBody(operation, inline)}
${renderResponse(operation, inline)}
${renderErrors(operation)}
</div>
</section>`
}

export function renderReference(
  document: OpenApiDocument,
  baseUrl: string,
  markdown: MarkdownRenderer,
  inline: InlineRenderer,
): { html: string; headings: Heading[] } {
  const introduction = markdown(document.info.description ?? '')
  const sections = (document.tags ?? []).map((tag) => markdown(tag.description ?? ''))
  const endpoints = listEndpoints(document)

  const html = [
    '<div class="reference-introduction">',
    '<h1>HTTP API</h1>',
    introduction.html,
    ...sections.map((section) => section.html),
    '</div>',
    ...endpoints.map((endpoint) => renderEndpoint(endpoint, baseUrl, markdown, inline)),
  ].join('\n')

  const headings = [
    ...introduction.headings,
    ...sections.flatMap((section) => section.headings),
    ...endpoints.map((endpoint) => ({ id: endpoint.id, text: endpoint.operation.summary ?? endpoint.path })),
  ]

  return { html, headings }
}
