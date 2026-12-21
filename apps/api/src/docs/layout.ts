import { escapeHtml } from './markdown'
import type { NavigationGroup, NavigationPage } from './navigation'
import type { PageSection } from './page'
import { pathOf } from './paths'
import script from './script.js' with { type: 'text' }
import type { SearchEntry } from './search'
import { renderSearch } from './search'
import { styles } from './styles'

type LayoutInput = {
  page: NavigationPage
  pages: NavigationPage[]
  navigation: NavigationGroup[]
  searchEntries: SearchEntry[]
}

function renderSectionLink(path: string, section: PageSection): string {
  const method = section.method ? `<span class="method">${section.method}</span>` : ''

  return `<li><a href="${path}#${section.id}">${method}${escapeHtml(section.text)}</a></li>`
}

// the page you're on lists its sections; an area's endpoints are listed from every page, one click away
function renderSectionLinks(page: NavigationPage, isCurrent: boolean): string {
  const sections = isCurrent ? page.content.sections : page.content.sections.filter((section) => section.method)

  if (sections.length === 0) {
    return ''
  }

  const path = pathOf(page.slug)

  return `<ul>${sections.map((section) => renderSectionLink(path, section)).join('')}</ul>`
}

function renderPageLink(page: NavigationPage, currentPage: NavigationPage): string {
  const isCurrent = page.slug === currentPage.slug
  const current = isCurrent ? ' aria-current="page"' : ''

  return `<li><a href="${pathOf(page.slug)}"${current}>${escapeHtml(page.content.title)}</a>${renderSectionLinks(page, isCurrent)}</li>`
}

function renderNavigation(input: LayoutInput): string {
  const groups = input.navigation.map((group) => {
    const links = group.pages.map((page) => renderPageLink(page, input.page))

    return `<h2>${escapeHtml(group.title)}</h2><ul>${links.join('')}</ul>`
  })

  return `<nav id="navigation" aria-label="Docs">${groups.join('')}<p class="sidebar-foot"><a href="/docs/openapi.json">OpenAPI document</a></p></nav>`
}

// the checkbox opens the menu on a phone without script; the search button shows once the script runs
function renderSidebar(input: LayoutInput): string {
  return `<header class="sidebar">
<input class="menu-toggle" id="menu-toggle" type="checkbox" aria-label="Menu" aria-controls="navigation">
<div class="sidebar-bar">
<a class="brand" href="/docs">BrawlTome API</a>
<button class="search-open" type="button" hidden>Search <kbd>/</kbd></button>
<label class="menu-label" for="menu-toggle">Menu</label>
</div>
${renderNavigation(input)}
</header>`
}

function renderPagerLink(page: NavigationPage | undefined, direction: 'previous' | 'next'): string {
  if (!page) {
    return '<span></span>'
  }

  const label = direction === 'previous' ? 'Previous' : 'Next'
  const rel = direction === 'previous' ? 'prev' : 'next'

  return `<a class="pager-${direction}" href="${pathOf(page.slug)}" rel="${rel}"><span>${label}</span>${escapeHtml(page.content.title)}</a>`
}

function renderPager(input: LayoutInput): string {
  const index = input.pages.findIndex((page) => page.slug === input.page.slug)
  const previous = renderPagerLink(input.pages[index - 1], 'previous')
  const next = renderPagerLink(input.pages[index + 1], 'next')

  return `<nav class="pager" aria-label="Pages">${previous}${next}</nav>`
}

export function renderLayout(input: LayoutInput): string {
  const { slug, content } = input.page
  const title = slug === '' ? 'BrawlTome API' : `${content.title} · BrawlTome API`
  const mainClass = content.isLinear ? ' class="linear"' : ''

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="The BrawlTome API: Brawlhalla data for your own site, as JSON over HTTPS.">
<style>${styles}</style>
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
${renderSidebar(input)}
<main id="content"${mainClass}>
${content.html}
${renderPager(input)}
</main>
${renderSearch(input.searchEntries)}
<script type="module">${script}</script>
</body>
</html>
`
}
