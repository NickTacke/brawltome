import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponLabel } from '../../weapon-label'
import type { StoryHit } from '../match-story'
import { actorColour } from '../replay/actor-colour'

type MoveChipsProps = {
  hits: StoryHit[]
  attacker: number | null
  // how many have landed in the replay, for the string being played
  landed?: number | null
  // the hits that were searched for, which stand out from the rest
  isHit?: (hit: StoryHit) => boolean
  // the others are only names, for a figure that says the damage in numbers
  look?: 'sized' | 'plain' | 'small'
}

// a hit is as wide as its damage, down to what its name needs
const remPerDamage = 0.15

const noFill = 'rgb(255 255 255 / 0.07)'

function fillOf(index: number, landed: number | null, isSought: boolean, colour: string): string {
  if (landed === null && !isSought) {
    return noFill
  }

  if (landed === null) {
    return `color-mix(in oklab, ${colour} 32%, transparent)`
  }

  return index < landed ? colour : noFill
}

// two hits of a string can be the same move on the same step, so a hit is told apart by its place
function inOrder(hits: StoryHit[]): Array<{ hit: StoryHit; index: number }> {
  return hits.map((hit, index) => ({ hit, index }))
}

const rowLooks = {
  sized: 'gap-y-1 max-lg:flex-nowrap max-lg:overflow-hidden',
  plain: 'gap-1',
  small: 'gap-1',
}

const chipLooks = {
  sized: 'h-6 px-1.5 text-[0.8125rem]',
  plain: 'h-7 px-2 text-sm',
  small: 'h-6 px-1.5 text-[0.8125rem]',
}

// a string in the order it landed. hits the target could do nothing about are joined to the one before
export function MoveChips({ hits, attacker, landed = null, isHit, look = 'sized' }: MoveChipsProps) {
  const colour = actorColour(attacker)

  return (
    <span className={`flex min-w-0 flex-wrap ${rowLooks[look]}`}>
      {inOrder(hits).map(({ hit, index }) => {
        const isNewWeapon = hit.weapon !== '' && hit.weapon !== hits[index - 1]?.weapon
        const isApart = index > 0 && !hit.isTrue && look === 'sized'
        const isSought = !isHit || isHit(hit)
        const isSoft = landed === null ? !isSought : index >= landed

        return (
          <span
            key={index}
            className={`flex shrink-0 items-center gap-1 leading-none font-semibold transition-[background-color,color] duration-100 ${chipLooks[look]} ${isApart ? 'ml-1' : ''} ${isSoft ? 'text-soft' : 'text-strong'}`}
            style={{
              background: fillOf(index, landed, isSought, colour),
              minWidth: look === 'sized' ? `${hit.damage * remPerDamage}rem` : undefined,
            }}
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
