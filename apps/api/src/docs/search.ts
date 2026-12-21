import { escapeHtml } from './markdown'

export type SearchEntry = { href: string; title: string; context: string; detail?: string }

function renderEntry(entry: SearchEntry): string {
  const detail = entry.detail ? `<span class="search-detail">${escapeHtml(entry.detail)}</span>` : ''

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
