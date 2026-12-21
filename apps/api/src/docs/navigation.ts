import type { IconName } from './icons'
import type { PageContent } from './page'
import type { PageSlug } from './paths'
import { pathOf } from './paths'
import type { SearchEntry } from './search'

export type NavigationPage = { slug: PageSlug; icon: IconName; content: PageContent }

// a group at the end sits at the bottom of the sidebar, apart from the list that grows
export type NavigationGroup = { title: string; pages: NavigationPage[]; isAtEnd?: boolean }

function listPageEntries(group: NavigationGroup, page: NavigationPage): SearchEntry[] {
  const path = pathOf(page.slug)
  const { title, sections, searchOnly = [] } = page.content

  const sectionEntries = [...sections, ...searchOnly].map((section) => ({
    href: `${path}#${section.id}`,
    title: section.text,
    context: title,
    icon: 'hashtag' as const,
    method: section.method,
    detail: section.path ?? section.names?.join(' '),
  }))

  return [{ href: path, title, context: group.title, icon: page.icon }, ...sectionEntries]
}

// one entry per page and per section; an endpoint also says its method and path, so "POST" or "/art" finds it
export function listSearchEntries(navigation: NavigationGroup[]): SearchEntry[] {
  return navigation.flatMap((group) => group.pages.flatMap((page) => listPageEntries(group, page)))
}
