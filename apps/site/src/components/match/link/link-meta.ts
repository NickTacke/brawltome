import type { MatchDetailContract } from '@brawltome/contracts'
import { siteOrigin } from '../../../site-origin'
import { momentClock } from '../match-format'
import { linkWordsOf } from './link-words'
import { momentAddress } from './moment-address'

// the map's picture, once the map was drawn. a card without one is the small kind
function pictureMeta({ mapPictureUrl, mapName }: MatchDetailContract) {
  if (!mapPictureUrl) {
    return [{ name: 'twitter:card', content: 'summary' }]
  }

  return [
    { property: 'og:image', content: mapPictureUrl },
    { property: 'og:image:alt', content: mapName },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:image', content: mapPictureUrl },
  ]
}

// the tab's title, and what a chat or a feed shows for the match's link, or for one to a moment of it
export function matchMeta(match: MatchDetailContract, momentMs: number | null = null) {
  const { title, description: about } = linkWordsOf(match)
  const description = momentMs === null ? about : `${about} · at ${momentClock(momentMs)}`

  return [
    { title: `${title} | BrawlTome` },
    { name: 'description', content: description },
    { property: 'og:site_name', content: 'BrawlTome' },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: momentAddress(siteOrigin, match.id, momentMs ?? 0) },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
    ...pictureMeta(match),
  ]
}
