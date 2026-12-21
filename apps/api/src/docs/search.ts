import type { IconName } from './icons'
import { renderIcon } from './icons'
import { escapeHtml } from './markdown'
import { renderMethod } from './method'

// an endpoint is marked by its method, anything else by its icon
export type SearchEntry = {
  href: string
  title: string
  context: string
  icon: IconName
  method?: string
  detail?: string
}

function renderEntry(entry: SearchEntry): string {
  const mark = entry.method ? renderMethod(entry.method, 'short') : renderIcon(entry.icon)
  const detail = entry.detail ? `<span class="search-detail">${escapeHtml(entry.detail)}</span>` : ''

  return `<li><a href="${entry.href}"><span class="search-mark">${mark}</span><span class="search-title">${escapeHtml(entry.title)}</span>${detail}<span class="search-context">${escapeHtml(entry.context)}</span></a></li>`
}

// every entry is on the page as a link; the script only hides the ones that don't match
export function renderSearch(entries: SearchEntry[]): string {
  return `<dialog class="search" aria-label="Search the docs">
<label class="search-field">${renderIcon('magnifier')}<input type="search" placeholder="Search the docs" aria-label="Search the docs" autocomplete="off" spellcheck="false"></label>
<ul>${entries.map(renderEntry).join('')}</ul>
<p class="search-empty" hidden>Nothing found</p>
<p class="search-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> Move</span><span><kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></p>
</dialog>`
}
