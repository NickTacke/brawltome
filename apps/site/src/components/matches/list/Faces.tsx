import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { RowPlayer } from './match-row-model'

// how wide its side has to be for the nth face with a count behind it, as faces are drawn on a phone. from a desk
// every match fits. the count before a face goes once that face is there
const rooms = [
  { face: 'contents', countBefore: 'hidden' },
  { face: 'hidden @min-[5.25rem]:contents', countBefore: '@min-[5.25rem]:hidden' },
  { face: 'hidden @min-[7.375rem]:contents', countBefore: '@min-[7.375rem]:hidden' },
  { face: 'hidden @min-[9.5rem]:contents', countBefore: '@min-[9.5rem]:hidden' },
  { face: 'hidden @min-[11.625rem]:contents', countBefore: '@min-[11.625rem]:hidden' },
  { face: 'hidden @min-[13.75rem]:contents', countBefore: '@min-[13.75rem]:hidden' },
  { face: 'hidden @min-[15.875rem]:contents', countBefore: '@min-[15.875rem]:hidden' },
]

// two faces fit everywhere
const alwaysFit = 2

function Face({ player }: { player: RowPlayer }) {
  return (
    <img
      src={legendAvatarUrl(player.legendKey, player.skinId)}
      alt={player.legendName}
      className="size-8 rounded-md bg-raised object-cover object-top lg:size-11"
    />
  )
}

// the portraits of a side, which is their container: where it has no room for all, the rest are counted
export function Faces({ players }: { players: RowPlayer[] }) {
  const isCrowd = players.length > alwaysFit

  return (
    <span className="flex shrink-0 items-center gap-0.5 lg:gap-1">
      {players.map((player, index) => (
        <span key={player.slot} className={isCrowd ? rooms[index]?.face : 'contents'}>
          <Face player={player} />
          {isCrowd && index < players.length - 1 ? (
            <span className={`text-[0.8125rem] font-semibold text-soft ${rooms[index + 1]?.countBefore}`}>
              +{players.length - 1 - index}
            </span>
          ) : null}
        </span>
      ))}
    </span>
  )
}
