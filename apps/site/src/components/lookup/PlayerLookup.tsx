import { raisedButtonStyle } from '../button-styles'
import type { EmoteName } from '../page-message/message-art'
import { EmotePicture } from '../page-message/message-art'
import { PageMessage } from '../page-message/PageMessage'
import { SearchBox } from '../search/SearchBox'
import type { LookupStatus } from './lookup-run'

type PlayerLookupProps = { playerId: number; status: LookupStatus; onRetry: () => void }

// the way on: another player when this one doesn't exist, the same lookup again when it failed
type LookupText = { art: EmoteName; heading: string; detail: string; way: 'search' | 'retry' | null }

function lookupText(playerId: number, status: LookupStatus): LookupText {
  const looking = `Looking up player ${playerId}…`
  const failed = `Couldn't look up player ${playerId}`

  switch (status) {
    case 'looking':
      return {
        art: 'telescope',
        heading: looking,
        detail: 'Asking Brawlhalla for this player. It usually takes a few seconds.',
        way: null,
      }
    case 'found':
      return { art: 'telescope', heading: looking, detail: 'Found. Loading the profile…', way: null }
    case 'missing':
      return {
        art: 'telescope',
        heading: 'Player not found',
        detail: `Brawlhalla has no player with ID ${playerId}. Check the ID, or search for the player by name.`,
        way: 'search',
      }
    case 'refused':
      return {
        art: 'rip',
        heading: failed,
        detail: 'Too many lookups from your connection right now. Wait a minute, then try again.',
        way: 'retry',
      }
    case 'unverified':
      return {
        art: 'rip',
        heading: failed,
        detail: "We couldn't verify your browser, which a lookup needs.",
        way: 'retry',
      }
    case 'failed':
      return {
        art: 'rip',
        heading: failed,
        detail: "Something went wrong on our side. It's usually back in a moment.",
        way: 'retry',
      }
  }
}

// while the api looks up a player the site has never stored
export function PlayerLookup({ playerId, status, onRetry }: PlayerLookupProps) {
  const { art, heading, detail, way } = lookupText(playerId, status)

  return (
    <PageMessage art={<EmotePicture name={art} />} title={heading} detail={detail} isAnnounced>
      {way === 'search' && <SearchBox />}
      {way === 'retry' && (
        <button type="button" onClick={onRetry} className={`mt-7 ${raisedButtonStyle}`}>
          Try again
        </button>
      )}
    </PageMessage>
  )
}
