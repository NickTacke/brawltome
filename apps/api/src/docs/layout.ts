import { escapeHtml } from './html'
import { iconCredit, renderIcon } from './icons'
import { renderMethod } from './method'
import type { NavigationGroup, NavigationPage } from './navigation'
import type { PageSection } from './page'
import { fontPaths, logoPath, pathOf, tabIconPath } from './paths'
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
  const method = section.method ? renderMethod(section.method, 'short') : ''
  const kind = section.method ? ' class="is-endpoint"' : ''

  return `<li${kind}><a href="${path}#${section.id}">${method}<span>${escapeHtml(section.text)}</span></a></li>`
}

// only the page you're on lists its sections, so the menu stays short as areas are added
function renderSectionLinks(page: NavigationPage): string {
  const { sections } = page.content

  if (sections.length === 0) {
    return ''
  }

  const path = pathOf(page.slug)

  return `<ul>${sections.map((section) => renderSectionLink(path, section)).join('')}</ul>`
}

function renderPageLink(page: NavigationPage, currentPage: NavigationPage): string {
  const isCurrent = page.slug === currentPage.slug
  const current = isCurrent ? ' aria-current="page"' : ''
  const link = `<a href="${pathOf(page.slug)}"${current}>${renderIcon(page.icon)}<span>${escapeHtml(page.content.title)}</span></a>`

  return isCurrent ? `<li>${link}${renderSectionLinks(page)}</li>` : `<li>${link}</li>`
}

function renderGroup(group: NavigationGroup, currentPage: NavigationPage): string {
  const links = group.pages.map((page) => renderPageLink(page, currentPage))

  return `<h2>${escapeHtml(group.title)}</h2><ul>${links.join('')}</ul>`
}

function renderNavigation(input: LayoutInput): string {
  const renderGroups = (groups: NavigationGroup[]) => groups.map((group) => renderGroup(group, input.page)).join('')
  const groups = renderGroups(input.navigation.filter((group) => !group.isAtEnd))
  const endGroups = renderGroups(input.navigation.filter((group) => group.isAtEnd))
  const document = `<a href="/docs/openapi.json">${renderIcon('documentText')}<span>OpenAPI document</span></a>`

  return `<nav id="navigation" class="sidebar" aria-label="Docs">${groups}${iconCredit}<div class="sidebar-end">${endGroups}<p class="sidebar-foot">${document}</p></div></nav>`
}

// the checkbox opens the menu on a phone without script, so it sits before the header and the menu it styles;
// the search button shows once the script runs
function renderTopBar(): string {
  return `<input class="menu-toggle" id="menu-toggle" type="checkbox" aria-label="Menu" aria-controls="navigation">
<header class="top-bar">
<a class="brand" href="/docs"><img src="${logoPath}" alt="BrawlTome API" width="34" height="40"></a>
<div class="top-bar-tools">
<button class="search-open" type="button" hidden>${renderIcon('magnifier')}<span>Search</span><kbd>/</kbd></button>
<label class="menu-label" for="menu-toggle">Menu</label>
</div>
</header>`
}

function renderPagerLink(page: NavigationPage | undefined, direction: 'previous' | 'next'): string {
  if (!page) {
    return '<span></span>'
  }

  const isPrevious = direction === 'previous'
  const label = isPrevious ? 'Previous' : 'Next'
  const rel = isPrevious ? 'prev' : 'next'
  const arrow = renderIcon(isPrevious ? 'arrowLeft' : 'arrowRight')
  const title = `<span>${escapeHtml(page.content.title)}</span>`
  const titleRow = isPrevious ? `${arrow}${title}` : `${title}${arrow}`

  return `<a class="pager-${direction}" href="${pathOf(page.slug)}" rel="${rel}"><span class="pager-label">${label}</span><span class="pager-title">${titleRow}</span></a>`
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

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="icon" href="${tabIconPath}" sizes="16x16 32x32 48x48">
<link rel="preload" href="${fontPaths.latin}" as="font" type="font/woff2" crossorigin>
<meta name="description" content="The BrawlTome API: Brawlhalla data for your own site, as JSON over HTTPS.">
<style>${styles}${content.styles ?? ''}</style>
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
${renderTopBar()}
${renderNavigation(input)}
<main id="content">
${content.html}
${renderPager(input)}
</main>
${renderSearch(input.searchEntries)}
<template id="icon-copy">${renderIcon('copy')}</template>
<template id="icon-copied">${renderIcon('check')}</template>
<template id="icon-failed">${renderIcon('danger')}</template>
<script type="module">${script}</script>
</body>
</html>
`
}
