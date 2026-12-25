import type { StringSoFar } from '@brawltome/game-player'
import { useEffect, useState } from 'react'
import type { LearnPageData } from '../../server/load-learn'
import { WipBadge } from '../page-stage'
import { wideRankingPageStyle } from '../rankings-layout'
import { ComboList } from './ComboList'
import { ComboPlayer } from './ComboPlayer'
import type { LearnChoice, LearnSearch } from './learn-choice'
import { choiceOf, firstOf, searchOf } from './learn-choice'
import { PlaySettings } from './PlaySettings'
import { firstPlayChoices, firstRoomChoices } from './play-choices'
import { TrainingRoom } from './TrainingRoom'

type LearnPageProps = LearnPageData & { search: LearnSearch; onPick: (search: LearnSearch) => void }

// the list goes beside the picture where both have room. the picture leaves enough of the window's height for the title
// and what is under it, and the last row takes what the list is longer
const sideBySide =
  '@min-[58rem]:grid @min-[58rem]:grid-cols-[clamp(30rem,min(63.3rem,(100dvh-24rem)*16/9),100%-28rem)_minmax(0,1fr)] @min-[58rem]:grid-rows-[auto_auto_1fr] @min-[58rem]:gap-x-12'

// under the picture the list stays narrow, so a bar is next to its combo
const listPlace =
  'mt-6 max-w-[35rem] @min-[58rem]:mt-0 @min-[58rem]:max-w-none @min-[58rem]:col-start-2 @min-[58rem]:row-span-3 @min-[58rem]:row-start-1'

export function LearnPage({ gameUrl, combos, search, onPick }: LearnPageProps) {
  const [playChoices, setPlayChoices] = useState(firstPlayChoices)
  const [roomChoices, setRoomChoices] = useState(firstRoomChoices)
  const [string, setString] = useState<StringSoFar | null>(null)
  const choice = choiceOf(combos, search)
  const isRoom = choice.combo === null

  // a touch screen has no controls for the training room, so there a link to it leads to a combo
  useEffect(() => {
    const first = firstOf(combos, choice.weapon)

    if (isRoom && first.combo && matchMedia('(pointer: coarse)').matches) {
      onPick(searchOf(first))
    }
  }, [isRoom, combos, choice.weapon, onPick])

  const pick = (picked: LearnChoice) => {
    setString(null)
    onPick(searchOf(picked))
  }

  return (
    <div className={`@container ${wideRankingPageStyle}`}>
      <div className="flex items-center gap-2.5 pr-11 sm:gap-4 md:pr-0">
        <h1 className="text-3xl font-bold tracking-tight text-strong sm:text-5xl">Learn</h1>
        <WipBadge />
      </div>
      <p className="mt-3 mb-6 text-soft">
        True combos, in the real game.
        <span className="pointer-coarse:hidden"> Click the picture and do it yourself.</span>
        <span className="hidden pointer-coarse:inline"> On a computer you can do them yourself.</span>
      </p>
      <ComboPlayer
        gameUrl={gameUrl}
        combo={choice.combo?.id}
        weapon={choice.weapon}
        opponent={roomChoices.opponent}
        damage={Number(roomChoices.damage)}
        isNeutralFirst={playChoices.up === 'neutral'}
        speed={Number(playChoices.speed)}
        onString={setString}
        className={`border-t border-line/60 pt-6 ${sideBySide}`}
      >
        {isRoom && <TrainingRoom string={string} choices={roomChoices} onChange={setRoomChoices} />}
        <div className={listPlace}>
          <ComboList combos={combos} choice={choice} onPick={pick} />
          <PlaySettings choices={playChoices} onChange={setPlayChoices} />
        </div>
      </ComboPlayer>
    </div>
  )
}
