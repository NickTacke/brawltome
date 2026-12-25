import { raisedButtonStyle } from '../button-styles'
import type { EmoteName } from '../page-message/message-art'
import { EmotePicture } from '../page-message/message-art'
import { PageMessage } from '../page-message/PageMessage'
import type { LookupStatus } from './lookup-run'

type PlayerLookupProps = { playerId: number; status: LookupStatus; onRetry: () => void }

type LookupText = { art: EmoteName; heading: string; detail: string; hasRetry: boolean }

function lookupText(playerId: number, status: LookupStatus): LookupText {
  const looking = `Looking up player ${playerId}…`
  const failed = `Couldn't look up player ${playerId}`

  switch (status) {
    case 'looking':
      return {
        art: 'telescope',
        heading: looking,
        detail: 'Asking Brawlhalla for this player. It usually takes a few seconds.',
        hasRetry: false,
      }
    case 'found':
      return { art: 'telescope', heading: looking, detail: 'Found. Loading the profile…', hasRetry: false }
    case 'missing':
      return {
        art: 'telescope',
        heading: 'Player not found',
        detail: `Brawlhalla didn't return a player with id ${playerId}. Check the id, or try again in a minute.`,
        hasRetry: true,
      }
    case 'refused':
      return {
        art: 'rip',
        heading: failed,
        detail: 'Too many lookups from your connection right now. Wait a minute, then try again.',
        hasRetry: true,
      }
    case 'unverified':
      return {
        art: 'rip',
        heading: failed,
        detail: "We couldn't verify your browser, which a lookup needs.",
        hasRetry: true,
      }
    case 'failed':
      return {
        art: 'rip',
        heading: failed,
        detail: "Something went wrong on our side. It's usually back in a moment.",
        hasRetry: true,
      }
  }
}

// while the api looks up a player the site has never stored
export function PlayerLookup({ playerId, status, onRetry }: PlayerLookupProps) {
  const { art, heading, detail, hasRetry } = lookupText(playerId, status)

  return (
    <PageMessage art={<EmotePicture name={art} />} title={heading} detail={detail} isAnnounced>
      {hasRetry && (
        <button type="button" onClick={onRetry} className={`mt-6 ${raisedButtonStyle}`}>
          Try again
        </button>
      )}
    </PageMessage>
  )
}
