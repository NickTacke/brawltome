import type { Area } from './areas'
import { renderEndpointIndex } from './areas'
import introductionText from './content/overview/introduction.md' with { type: 'text' }
import moreText from './content/overview/more.md' with { type: 'text' }
import requestText from './content/overview/request.md' with { type: 'text' }
import type { Markdown } from './markdown'
import { escapeHtml } from './markdown'
import type { PageContent } from './page'
import { pathOf } from './paths'
import { renderRows } from './rows'

function renderAreaIndex(area: Area): string {
  const count = area.endpoints.length === 1 ? '1 endpoint' : `${area.endpoints.length} endpoints`

  return `<section class="area-index">
<h3><a href="${pathOf(area.slug)}">${escapeHtml(area.title)}</a> <span>${count}</span></h3>
${renderEndpointIndex(area)}
</section>`
}

// the opening and what holds for every area read down one column, next to one request and its answer.
// `basics` is the OpenAPI document's own description: base URL, authentication, limits and errors
export function renderOverview(basics: string, areas: Area[], markdown: Markdown): PageContent {
  const text = markdown.block(`${introductionText}\n${basics}`)
  const request = renderRows(requestText, markdown.block)
  const areaIndex = { html: areas.map(renderAreaIndex).join(''), headings: [] }
  const more = renderRows(moreText, markdown.block, { areas: areaIndex })

  const html = `<section class="opening">
<div class="opening-text">${text.html}</div>
<div class="opening-request">${request.html}</div>
</section>
${more.html}`

  return { title: 'Overview', html, sections: [...text.headings, ...more.headings] }
}
