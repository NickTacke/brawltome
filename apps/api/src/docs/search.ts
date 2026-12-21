import { escapeHtml } from './markdown'
import { renderMethod } from './method'

export type SearchEntry = { href: string; title: string; context: string; method?: string; detail?: string }

function renderEntry(entry: SearchEntry): string {
  const method = entry.method ? `${renderMethod(entry.method)} ` : ''
  const detail = entry.detail ? `<span class="search-detail">${method}${escapeHtml(entry.detail)}</span>` : ''

  return `<li><a href="${entry.href}"><span class="search-title">${escapeHtml(entry.title)}</span>${detail}<span class="search-context">${escapeHtml(entry.context)}</span></a></li>`
}

// every entry is on the page as a link; the script only hides the ones that don't match
export function renderSearch(entries: SearchEntry[]): string {
  return `<dialog class="search" aria-label="Search the docs">
<input type="search" placeholder="Search the docs" aria-label="Search the docs" autocomplete="off" spellcheck="false">
<ul>${entries.map(renderEntry).join('')}</ul>
<p class="search-empty" hidden>Nothing found</p>
</dialog>`
}
