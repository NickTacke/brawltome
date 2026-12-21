import { escapeHtml } from './markdown'
import { renderMethod } from './method'
import type { Endpoint, OpenApiDocument } from './openapi'
import { listEndpoints } from './openapi'
import type { AreaPageSlug } from './paths'
import { areaSlugOf, pathOf } from './paths'

export type Area = { name: string; title: string; slug: AreaPageSlug; description: string; endpoints: Endpoint[] }

// an area is a tag of the document with the endpoints that carry it, so a new public section shows up by itself
export function listAreas(document: OpenApiDocument): Area[] {
  const endpoints = listEndpoints(document)

  return (document.tags ?? []).map((tag) => ({
    name: tag.name,
    title: tag['x-displayName'] ?? tag.name,
    slug: areaSlugOf(tag.name),
    description: tag.description ?? '',
    endpoints: endpoints.filter((endpoint) => endpoint.operation.tags?.includes(tag.name)),
  }))
}

// the title leads and the route sits under it; the overview lays the same two out side by side
function renderEndpointLink(area: Area, endpoint: Endpoint): string {
  const href = `${pathOf(area.slug)}#${endpoint.id}`
  const route = `${renderMethod(endpoint.method)} <span class="endpoint-path">${escapeHtml(endpoint.path)}</span>`

  return `<li><a href="${href}"><span class="endpoint-title">${escapeHtml(endpoint.title)}</span><span class="endpoint-route">${route}</span></a></li>`
}

export function renderEndpointIndex(area: Area): string {
  const links = area.endpoints.map((endpoint) => renderEndpointLink(area, endpoint))

  return `<ul class="endpoint-index">${links.join('')}</ul>`
}
