import startGuide from './content/start.md' with { type: 'text' }
import { pathOf, renderLayout } from './layout'
import type { Heading, Markdown } from './markdown'
import { createMarkdown } from './markdown'
import type { PackageReadmes } from './package-readmes'
import { readPackageReadmes } from './package-readmes'
import type { Endpoint, OpenApiDocument } from './reference'
import { listEndpoints, renderReference } from './reference'
import type { SearchEntry } from './search'

export const pageSlugs = ['', 'api-client', 'replay-viewer', 'replay-core', 'reference'] as const

export type PageSlug = (typeof pageSlugs)[number]

export type NavigationGroup = { title: string; pages: Array<{ slug: PageSlug; title: string }> }

export const navigation: NavigationGroup[] = [
  { title: 'Guide', pages: [{ slug: '', title: 'Start here' }] },
  {
    title: 'Packages',
    pages: [
      { slug: 'api-client', title: 'api-client' },
      { slug: 'replay-viewer', title: 'replay-viewer' },
      { slug: 'replay-core', title: 'replay-core' },
    ],
  },
  { title: 'HTTP API', pages: [{ slug: 'reference', title: 'Reference' }] },
]

const linkTargets: Record<string, string> = {
  'https://api.brawltome.app/docs': '/docs',
  'https://api.brawltome.app/docs/openapi.json': '/docs/openapi.json',
  'https://www.npmjs.com/package/@brawltome/api-client': '/docs/api-client',
  'https://www.npmjs.com/package/@brawltome/replay-viewer': '/docs/replay-viewer',
  'https://www.npmjs.com/package/@brawltome/replay-core': '/docs/replay-core',
}

type PageContent = { title: string; html: string; headings: Heading[] }

// the license is on npm and in the repository; here it is noise
function withoutLicense(readme: string): string {
  return readme.replace(/\n## License\n[\s\S]*$/, '\n')
}

function renderReadme(markdown: Markdown, readme: string): PageContent {
  const rendered = markdown.block(withoutLicense(readme))
  const title = /^# (.+)$/m.exec(readme)?.[1] ?? ''

  return { title, ...rendered }
}

function renderPageContents(
  markdown: Markdown,
  document: OpenApiDocument,
  baseUrl: string,
  readmes: PackageReadmes,
): Record<PageSlug, PageContent> {
  const reference = renderReference(document, baseUrl, markdown.block, markdown.inline)

  return {
    '': { title: 'BrawlTome replay API', ...markdown.block(startGuide) },
    'api-client': renderReadme(markdown, readmes['api-client']),
    'replay-viewer': renderReadme(markdown, readmes['replay-viewer']),
    'replay-core': renderReadme(markdown, readmes['replay-core']),
    reference: { title: 'HTTP API', ...reference },
  }
}

type NavigationPage = NavigationGroup['pages'][number]

function listPageEntries(
  group: NavigationGroup,
  page: NavigationPage,
  content: PageContent,
  routes: Map<string, string>,
): SearchEntry[] {
  const path = pathOf(page.slug)

  const sections = content.headings.map((heading) => {
    const href = `${path}#${heading.id}`

    return { href, title: heading.text, context: page.title, detail: routes.get(href) }
  })

  return [{ href: path, title: page.title, context: group.title }, ...sections]
}

// one entry per page and per section; an endpoint also says its method and path, so "POST" or "/art" finds it
function listSearchEntries(contents: Record<PageSlug, PageContent>, endpoints: Endpoint[]): SearchEntry[] {
  const routes = new Map(
    endpoints.map((endpoint) => [`${pathOf('reference')}#${endpoint.id}`, `${endpoint.method} ${endpoint.path}`]),
  )

  return navigation.flatMap((group) =>
    group.pages.flatMap((page) => listPageEntries(group, page, contents[page.slug], routes)),
  )
}

export type DocsPages = Record<PageSlug, string>

export async function renderDocsPages(document: OpenApiDocument, baseUrl: string): Promise<DocsPages> {
  const markdown = await createMarkdown(linkTargets)
  const readmes = await readPackageReadmes()
  const contents = renderPageContents(markdown, document, baseUrl, readmes)
  const endpoints: Endpoint[] = listEndpoints(document)
  const searchEntries = listSearchEntries(contents, endpoints)

  const render = (slug: PageSlug) =>
    renderLayout({ slug, content: contents[slug], navigation, endpoints, searchEntries })

  return {
    '': render(''),
    'api-client': render('api-client'),
    'replay-viewer': render('replay-viewer'),
    'replay-core': render('replay-core'),
    reference: render('reference'),
  }
}

export function isPageSlug(slug: string): slug is PageSlug {
  return (pageSlugs as readonly string[]).includes(slug)
}
