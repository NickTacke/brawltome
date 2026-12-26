import { answerExamples, formatAnswer } from './answers'
import type { Area } from './areas'
import { renderEndpointIndex } from './areas'
import { renderCurl } from './curl'
import { escapeHtml } from './html'
import type { MarkdownRenderer } from './markdown'
import { renderHeading } from './markdown'
import { renderMethod } from './method'
import type { Endpoint, Operation, Parameter, Response } from './openapi'
import type { PageContent } from './page'
import type { InlineRenderer, Schema } from './schema'
import { renderFields, renderSchema } from './schema'

type ErrorCode = { status: string; code: string; message: string; dataFields: string[] }

// how each endpoint reads with @brawltome/api-client; a test checks every public operation has one
export const clientCalls: Record<string, string> = {
  'player.byId': 'const { player } = await brawltome.getPlayer(58996266)',
  'player.byIds': 'const { players } = await brawltome.getPlayers([58996266, 2752696])',
  'player.search': "const { players } = await brawltome.findPlayers('spung')",
  'player.history': "const { ladders } = await brawltome.getHistory(58996266, { since: '2026-12-23T20:15:00Z' })",
  'player.ladder': "const { ladders } = await brawltome.getLadder('1v1', { region: 'EU' })",
  'statistics.legendPlayers': "const { standings } = await brawltome.getLegendPlayers('ada', { region: 'EU' })",
  'statistics.playerLegendPlaces': 'const { places } = await brawltome.getLegendPlaces(58996266)',
  'clan.guild': 'const { guild } = await brawltome.getGuild(1083041)',
  'clan.guilds': "const { standings } = await brawltome.getGuilds({ order: 'allTime' })",
  'replays.submit': "const parse = await brawltome.uploadReplay(await readFile('match.replay'), 'match.replay')",
  'replays.byId': 'const parse = await brawltome.getParse(id)',
  'replays.setVisibility': "await brawltome.setVisibility(id, 'private')",
  'replays.data': 'const data = await brawltome.getData(id)',
  'replays.timeline': 'const timeline = await brawltome.getTimeline(id)',
  'replays.art': 'const art = await brawltome.getArt(id)',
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

function renderParameters(title: string, parameters: Parameter[], inline: InlineRenderer): string {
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

  return `<h3>${title}</h3>${renderFields(fields, inline, 'request')}`
}

function renderRequestBody(operation: Operation, inline: InlineRenderer): string {
  const form = operation.requestBody?.content['multipart/form-data']?.schema
  const json = operation.requestBody?.content['application/json']?.schema

  if (form) {
    return `<h3>Form fields</h3>${renderFields(form, inline, 'request')}`
  }

  return json ? `<h3>JSON body</h3>${renderFields(json, inline, 'request')}` : ''
}

function renderResponse(operation: Operation, inline: InlineRenderer): string {
  const schema = operation.responses['200']?.content?.['application/json']?.schema

  if (!schema) {
    return ''
  }

  return `<h3>Answer ${renderStatus('200')}</h3>${renderSchema(schema, inline)}`
}

// coloured by class: 2xx worked, 4xx is the caller's to fix, 5xx is ours
function renderStatus(status: string): string {
  const statusClass = /^[1-5]/.test(status) ? ` status-${status.charAt(0)}xx` : ''

  return `<span class="status${statusClass}">${escapeHtml(status)}</span>`
}

// error messages are plain text, such as "Bearer <key>", so they're escaped rather than read as markdown
function renderErrorRow(error: ErrorCode): string {
  const data = error.dataFields.map((field) => `<code>${escapeHtml(field)}</code>`).join(', ')
  const dataNote = data === '' ? '' : `. Has ${data}`

  return `<tr><td>${renderStatus(error.status)}</td><td><code>${escapeHtml(error.code)}</code></td><td>${escapeHtml(error.message)}${dataNote}</td></tr>`
}

function renderErrors(operation: Operation): string {
  const rows = listErrorCodes(operation.responses).map(renderErrorRow)

  return `<h3>Errors</h3><div class="table"><table><thead><tr><th>Status</th><th>Code</th><th>When</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
}

function renderAnswerExample(endpoint: Endpoint, markdown: MarkdownRenderer): string {
  const answer = answerExamples[endpoint.operation.operationId]

  if (answer === undefined) {
    return ''
  }

  const code = markdown(['```json 200', formatAnswer(answer), '```'].join('\n')).html

  return `<div class="answer-example">${code}</div>`
}

// both requests are on the page; the script turns them into tabs
function renderExamples(endpoint: Endpoint, baseUrl: string, markdown: MarkdownRenderer): string {
  const clientCall = clientCalls[endpoint.operation.operationId]
  const curl = markdown(['```sh curl', renderCurl(endpoint, baseUrl), '```'].join('\n')).html
  const client = clientCall ? markdown(['```ts api-client', clientCall, '```'].join('\n')).html : ''

  return `<div class="endpoint-examples"><div class="code-tabs">${curl}${client}</div>${renderAnswerExample(endpoint, markdown)}</div>`
}

function renderEndpoint(
  endpoint: Endpoint,
  baseUrl: string,
  markdown: MarkdownRenderer,
  inline: InlineRenderer,
): string {
  const { operation } = endpoint
  const parameters = operation.parameters ?? []
  const pathParameters = parameters.filter((parameter) => parameter.in === 'path')
  const queryParameters = parameters.filter((parameter) => parameter.in === 'query')

  return `<section class="endpoint">
<div class="endpoint-head">
${renderHeading(2, endpoint.id, escapeHtml(endpoint.title))}
<p class="route">${renderMethod(endpoint.method)} ${escapeHtml(endpoint.path)}</p>
${markdown(operation.description ?? '').html}
</div>
${renderExamples(endpoint, baseUrl, markdown)}
<div class="endpoint-details">
${renderParameters('Path parameters', pathParameters, inline)}
${renderParameters('Query parameters', queryParameters, inline)}
${renderRequestBody(operation, inline)}
${renderResponse(operation, inline)}
${renderErrors(operation)}
</div>
</section>`
}

// on a wide screen the area's own text sits next to its list of endpoints, in the column the examples use
export function renderArea(
  area: Area,
  baseUrl: string,
  markdown: MarkdownRenderer,
  inline: InlineRenderer,
): PageContent {
  const text = markdown(area.description)

  const html = [
    '<section class="area-introduction">',
    `<h1>${escapeHtml(area.title)}</h1>`,
    `<nav class="area-endpoints" aria-label="Endpoints"><p class="area-endpoints-title">Endpoints</p>${renderEndpointIndex(area)}</nav>`,
    `<div class="area-text">${text.html}</div>`,
    '</section>',
    ...area.endpoints.map((endpoint) => renderEndpoint(endpoint, baseUrl, markdown, inline)),
  ].join('\n')

  const endpointSections = area.endpoints.map((endpoint) => ({
    id: endpoint.id,
    text: endpoint.title,
    method: endpoint.method,
    path: endpoint.path,
  }))

  return { title: area.title, html, sections: [...text.headings, ...endpointSections] }
}
