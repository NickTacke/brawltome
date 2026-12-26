export const fixedPageSlugs = ['', 'guides/replays', 'api-client', 'replay-viewer', 'replay-core'] as const

export type FixedPageSlug = (typeof fixedPageSlugs)[number]

export type AreaPageSlug = `reference/${string}`

export type PageSlug = FixedPageSlug | AreaPageSlug

export const referenceIndexPath = '/docs/reference'

// pages that moved; the npm packages' published readmes still link to the old address
export const movedPages = [{ from: '/docs/reference/replay-api', to: '/docs/reference/replays' }] as const

export const logoPath = '/docs/logo.png'

export const tabIconPath = '/docs/favicon.ico'

// the site's own typeface; the cyrillic file is left out, the docs have no cyrillic text
export const fontPaths = {
  latin: '/docs/fonts/golos-text-latin.woff2',
  latinExtended: '/docs/fonts/golos-text-latin-ext.woff2',
} as const

export function pathOf(slug: PageSlug): string {
  return slug === '' ? '/docs' : `/docs/${slug}`
}

// an area's name is its OpenAPI tag, and it becomes part of an address
export function areaSlugOf(areaName: string): AreaPageSlug {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(areaName)) {
    throw new Error(`render the docs: the tag "${areaName}" can't be a page address; use lowercase words and dashes`)
  }

  return `reference/${areaName}`
}
