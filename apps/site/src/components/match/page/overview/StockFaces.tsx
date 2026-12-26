import { LegendMark } from '../../LegendMark'
import type { BoardPlayer, StockKind, TakenStock } from './board'
import { stockKinds } from './board'
import { Mark } from './Mark'

const words: Record<StockKind, (count: number) => string> = {
  own: () => 'SD',
  teammate: () => 'Teammate',
  enemy: (count) => (count === 1 ? 'KO' : 'KOs'),
}

// more faces than this stand closer and smaller
const roomyCount = 6

type StockFacesProps = { player: BoardPlayer; faceSize: string; wordSize: string }

type FaceGroupProps = StockFacesProps & { kind: StockKind; stocks: TakenStock[] }

type StockFaceProps = Pick<TakenStock, 'victim' | 'kind'> & { size: string }

// a fall is the word alone: the player's own face among the ones they took would look like one more of those
function StockFace({ victim, kind, size }: StockFaceProps) {
  if (kind === 'own') {
    return (
      <span className={`flex items-center justify-center bg-white/10 text-xs font-bold text-strong ${size}`}>
        {words.own(1)}
      </span>
    )
  }

  return <LegendMark player={victim} slot={victim.slot} className={size} isDecorative />
}

function FaceGroup({ player, kind, stocks, faceSize, wordSize }: FaceGroupProps) {
  const { slot, player: summary } = player.matchPlayer
  const isMany = player.stocks.length > roomyCount

  return (
    <span className={`flex items-center max-sm:flex-wrap ${isMany ? 'gap-1' : 'gap-2 sm:gap-2.5'}`}>
      {kind === 'own' ? null : (
        <span className={`text-soft ${isMany ? 'mr-1' : ''} ${wordSize}`}>{words[kind](stocks.length)}</span>
      )}
      {stocks.map((stock) => (
        <Mark
          key={`${stock.ko.victim}-${stock.ko.timeMs}`}
          slot={slot}
          part={{ topic: 'stocks', at: player.stocks.indexOf(stock) }}
          label={`${summary.name}, ${words[kind](1)} ${stocks.indexOf(stock) + 1} of ${stocks.length}`}
          className="flex-none rounded-md transition-[filter] duration-100 hover:brightness-125 data-[open=true]:brightness-125"
        >
          <StockFace victim={stock.victim} kind={kind} size={`rounded-md ${isMany ? 'size-7 sm:size-6' : faceSize}`} />
        </Mark>
      ))}
    </span>
  )
}

// every stock a player took, as the face of who lost it: a press on one shows how it went
export function StockFaces(props: StockFacesProps) {
  const { stocks } = props.player
  const groups = stockKinds.map((kind) => ({ kind, stocks: stocks.filter((stock) => stock.kind === kind) }))
  const hasKo = stocks.some(({ kind }) => kind === 'enemy')

  return (
    <span className="flex flex-none items-center gap-x-4 gap-y-1 max-sm:flex-wrap sm:gap-x-5">
      {groups.map((group) => (group.stocks.length > 0 ? <FaceGroup key={group.kind} {...props} {...group} /> : null))}
      {hasKo ? null : <span className={`text-soft ${props.wordSize}`}>No KOs</span>}
    </span>
  )
}
