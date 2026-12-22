import { useMemo } from 'react'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { damageTextColour } from '../../match-styles'
import type { MatchStory, StoryMoment } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import type { Fix, PunishedMove } from './fixes'
import { readFixes } from './fixes'
import { leadWords } from './lead-words'
import type { ReviewEntry } from './ReviewSection'
import { ReviewSection } from './ReviewSection'

const movesShown = 4

// the player's own moves it happened out of more than once, each with how often
function Moves({ moves, slot }: { moves: PunishedMove[]; slot: number }) {
  return (
    <span className="mt-3 flex flex-wrap gap-x-2.5 gap-y-1.5">
      {moves.slice(0, movesShown).map(({ hit, count }) => (
        <span key={`${hit.weapon}.${hit.code}`} className="flex items-center gap-1.5">
          <MoveChips hits={[hit]} attacker={slot} look="plain" />
          <span className="text-sm font-semibold text-soft tabular-nums">{count}</span>
        </span>
      ))}
    </span>
  )
}

function entryOf(fix: Fix, slot: number, story: MatchStory): ReviewEntry {
  const { key, title, count, cost, note, koDamage, moves, moments, isDealt } = fix

  const detail = (
    <>
      {note ? <span className="mt-0.5 block text-soft">{note}</span> : null}
      {moves.length > 0 ? <Moves moves={moves} slot={slot} /> : null}
    </>
  )

  if (koDamage !== null) {
    const figure = <span style={{ color: damageTextColour(koDamage) }}>{formatDamage(koDamage)}</span>

    const spoken = `${title}, at ${formatDamage(koDamage)}`

    return { key, count, figure, title, spoken, detail, aside: null, moments, captionOf: ownCaption }
  }

  // a kill chance is told by how much damage the enemy was on
  const captionOf = isDealt ? (moment: StoryMoment) => damageBefore(story, moment) : ownCaption

  return { key, count, title, spoken: title, detail, aside: formatDamage(cost), moments, captionOf }
}

function ownCaption({ lead }: StoryMoment): string {
  return leadWords(lead, 'own')
}

function damageBefore({ openings }: MatchStory, moment: StoryMoment): string {
  const opening = openings.find(({ index }) => `punish-${index}` === moment.key)

  return opening ? `Enemy at ${formatDamage(opening.damageFrom)}` : ''
}

type FixSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// what cost the picked player the most, the costliest open with every time it happened
export function FixSection({ story, replay, picked }: FixSectionProps) {
  const { slot, player } = picked
  const entries = useMemo(() => readFixes(story, player).map((fix) => entryOf(fix, slot, story)), [story, player, slot])

  return (
    <ReviewSection
      id="fix"
      title="What to fix"
      entries={entries}
      empty="Never hit the same way twice"
      story={story}
      replay={replay}
    />
  )
}
