import type { Area } from './areas'
import { listAreas } from './areas'
import replaysGuide from './content/guides/replays.md' with { type: 'text' }
import { renderCorePage } from './core-page'
import { renderGuide } from './guide'
import type { IconName } from './icons'
import { areaIconOf } from './icons'
import { renderLayout } from './layout'
import type { Markdown } from './markdown'
import { createMarkdown } from './markdown'
import type { NavigationGroup, NavigationPage } from './navigation'
import { listSearchEntries } from './navigation'
import type { OpenApiDocument } from './openapi'
import { renderOverview } from './overview'
import { readPackageReadmes } from './package-readmes'
import type { PageContent } from './page'
import type { FixedPageSlug } from './paths'
import { pathOf } from './paths'
import { renderArea } from './reference'
import { renderRows } from './rows'
import { renderViewerPage } from './viewer-page'

const linkTargets: Record<string, string> = {
  'https://api.brawltome.app/docs': '/docs',
  'https://api.brawltome.app/docs/openapi.json': '/docs/openapi.json',
  'https://www.npmjs.com/package/@brawltome/api-client': '/docs/api-client',
  'https://www.npmjs.com/package/@brawltome/replay-viewer': '/docs/replay-viewer',
  'https://www.npmjs.com/package/@brawltome/replay-core': '/docs/replay-core',
}

// the license is on npm and in the repository; here it is noise
function withoutLicense(readme: string): string {
  return readme.replace(/\n## License\n[\s\S]*$/, '\n')
}

function renderReadme(markdown: Markdown, readme: string): PageContent {
  const rendered = renderRows(withoutLicense(readme), markdown.block, {}, 'sections')
  const title = /^# @brawltome\/(.+)$/m.exec(readme)?.[1] ?? ''

  return { title, html: rendered.html, sections: rendered.headings }
}

async function renderFixedPages(
  markdown: Markdown,
  document: OpenApiDocument,
  areas: Area[],
): Promise<Record<FixedPageSlug, PageContent>> {
  const readmes = await readPackageReadmes()

  return {
    '': renderOverview(document.info.description ?? '', areas, markdown),
    'guides/replays': renderGuide(replaysGuide, markdown),
    'api-client': renderReadme(markdown, readmes['api-client']),
    'replay-viewer': await renderViewerPage(withoutLicense(readmes['replay-viewer']), markdown),
    'replay-core': await renderCorePage(withoutLicense(readmes['replay-core']), markdown),
  }
}

function groupPages(fixed: Record<FixedPageSlug, PageContent>, areaPages: NavigationPage[]): NavigationGroup[] {
  const page = (slug: FixedPageSlug, icon: IconName): NavigationPage => ({ slug, icon, content: fixed[slug] })
  const packages = (['api-client', 'replay-viewer', 'replay-core'] as const).map((slug) => page(slug, 'box'))

  return [
    { title: 'Get started', pages: [page('', 'compass')] },
    { title: 'Guides', pages: [page('guides/replays', 'book')] },
    { title: 'API reference', pages: areaPages },
    { title: 'Packages', pages: packages, isAtEnd: true },
  ]
}

// with one area its page is the reference; with more, the overview lists them
function findReferenceTarget(areas: Area[]): string {
  return areas.length === 1 ? pathOf(areas[0].slug) : `${pathOf('')}#api-areas`
}

export type DocsPages = { htmlByPath: ReadonlyMap<string, string>; referenceTarget: string }

export async function renderDocsPages(document: OpenApiDocument, baseUrl: string): Promise<DocsPages> {
  const markdown = await createMarkdown(linkTargets)
  const areas = listAreas(document)
  const fixed = await renderFixedPages(markdown, document, areas)

  const areaPages = areas.map((area) => ({
    slug: area.slug,
    icon: areaIconOf(area.name),
    content: renderArea(area, baseUrl, markdown.block, markdown.inline),
  }))

  const navigation = groupPages(fixed, areaPages)
  const searchEntries = listSearchEntries(navigation)
  const pages = navigation.flatMap((group) => group.pages)

  const htmlByPath = new Map(
    pages.map((page) => [pathOf(page.slug), renderLayout({ page, pages, navigation, searchEntries })]),
  )

  if (htmlByPath.size !== pages.length) {
    throw new Error('render the docs: two pages share one address; check the public sections for a repeated name')
  }

  return { htmlByPath, referenceTarget: findReferenceTarget(areas) }
}
