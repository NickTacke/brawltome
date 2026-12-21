import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponLabel } from '../../weapon-label'
import type { StoryHit } from '../match-story'
import { actorColour } from '../replay/actor-colour'

type MoveChipsProps = {
  hits: StoryHit[]
  attacker: number | null
  // how many have landed in the replay, for the string being played
  landed?: number | null
}

// a hit is as wide as its damage, down to what its name needs
const remPerDamage = 0.15

function fillOf(index: number, landed: number | null, colour: string): string {
  if (landed === null) {
    return `color-mix(in oklab, ${colour} 32%, transparent)`
  }

  return index < landed ? colour : 'rgb(255 255 255 / 0.07)'
}

// two hits of a string can be the same move on the same step, so a hit is told apart by its place
function inOrder(hits: StoryHit[]): Array<{ hit: StoryHit; index: number }> {
  return hits.map((hit, index) => ({ hit, index }))
}

// a string in the order it landed. hits the target could do nothing about are joined to the one before
export function MoveChips({ hits, attacker, landed = null }: MoveChipsProps) {
  const colour = actorColour(attacker)

  return (
    <span className="flex min-w-0 flex-wrap gap-y-1 max-lg:flex-nowrap max-lg:overflow-hidden">
      {inOrder(hits).map(({ hit, index }) => {
        const isNewWeapon = hit.weapon !== '' && hit.weapon !== hits[index - 1]?.weapon
        const isJoined = index > 0 && hit.isTrue
        const isToCome = landed !== null && index >= landed

        return (
          <span
            key={index}
            className={`flex h-6 shrink-0 items-center gap-1 px-1.5 text-[0.8125rem] leading-none font-semibold transition-[background-color,color] duration-100 ${isJoined || index === 0 ? '' : 'ml-1'} ${isToCome ? 'text-soft' : 'text-strong'}`}
            style={{ background: fillOf(index, landed, colour), minWidth: `${hit.damage * remPerDamage}rem` }}
          >
            {isNewWeapon ? (
              <img src={weaponImageUrl(hit.weapon)} alt={weaponLabel(hit.weapon)} className="size-4 object-contain" />
            ) : null}
            {hit.code}
          </span>
        )
      })}
    </span>
  )
}
