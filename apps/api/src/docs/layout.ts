import type { Heading } from './markdown'
import { escapeHtml } from './markdown'
import type { NavigationGroup, PageSlug } from './pages'
import type { Endpoint } from './reference'
import script from './script.js' with { type: 'text' }
import type { SearchEntry } from './search'
import { renderSearch } from './search'
import { styles } from './styles'

type NavigationPage = NavigationGroup['pages'][number]

type LayoutInput = {
  slug: PageSlug
  content: { title: string; html: string; headings: Heading[] }
  navigation: NavigationGroup[]
  endpoints: Endpoint[]
  searchEntries: SearchEntry[]
}

export function pathOf(slug: PageSlug): string {
  return slug === '' ? '/docs' : `/docs/${slug}`
}

// the reference lists its endpoints under its own link, so they're one click away from every page
function renderEndpointLinks(endpoints: Endpoint[]): string {
  const links = endpoints.map(
    (endpoint) =>
      `<li><a href="/docs/reference#${endpoint.id}">${escapeHtml(endpoint.operation.summary ?? endpoint.path)}</a></li>`,
  )

  return `<ul>${links.join('')}</ul>`
}

function renderNavigation(input: LayoutInput): string {
  const groups = input.navigation.map((group) => {
    const links = group.pages.map((page) => {
      const current = page.slug === input.slug ? ' aria-current="page"' : ''
      const endpoints = page.slug === 'reference' ? renderEndpointLinks(input.endpoints) : ''

      return `<li><a href="${pathOf(page.slug)}"${current}>${escapeHtml(page.title)}</a>${endpoints}</li>`
    })

    return `<h2>${escapeHtml(group.title)}</h2><ul>${links.join('')}</ul>`
  })

  return `<nav id="navigation" aria-label="Docs">${groups.join('')}</nav>`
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

function renderTableOfContents(headings: Heading[]): string {
  if (headings.length < 2) {
    return '<aside class="toc"></aside>'
  }

  const links = headings.map((heading) => `<li><a href="#${heading.id}">${escapeHtml(heading.text)}</a></li>`)

  return `<aside class="toc" aria-label="On this page"><p>On this page</p><ul>${links.join('')}</ul></aside>`
}

function renderPagerLink(page: NavigationPage | undefined, direction: 'previous' | 'next'): string {
  if (!page) {
    return '<span></span>'
  }

  const label = direction === 'previous' ? 'Previous' : 'Next'

  return `<a class="pager-${direction}" href="${pathOf(page.slug)}" rel="${direction === 'previous' ? 'prev' : 'next'}"><span>${label}</span>${escapeHtml(page.title)}</a>`
}

function renderPager(input: LayoutInput): string {
  const pages = input.navigation.flatMap((group) => group.pages)
  const index = pages.findIndex((page) => page.slug === input.slug)

  return `<nav class="pager" aria-label="Pages">${renderPagerLink(pages[index - 1], 'previous')}${renderPagerLink(pages[index + 1], 'next')}</nav>`
}

export function renderLayout(input: LayoutInput): string {
  const title = input.slug === '' ? 'BrawlTome API' : `${input.content.title} · BrawlTome API`
  const pageClass = input.slug === 'reference' ? 'page page-reference' : 'page'

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="Brawlhalla replays for your site: upload a .replay file, read the match, play it back.">
<style>${styles}</style>
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
${renderSidebar(input)}
<div class="${pageClass}">
<main id="content">
${input.content.html}
${renderPager(input)}
</main>
${renderTableOfContents(input.content.headings)}
</div>
${renderSearch(input.searchEntries)}
<script type="module">${script}</script>
</body>
</html>
`
}
