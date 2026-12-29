import { useMemo, useState } from 'react'
import { AppWindow } from './AppWindow'
import type { Shot } from './GameScreen'
import { GameScreen } from './GameScreen'
import type { NightMatch, Rank } from './night'
import { defaultRank, nightAt } from './night'
import { ResultCard, SoloCard, TeamCard, TeammateCard } from './overlay-cards'
import { RankPicker } from './RankPicker'
import { Steps } from './Steps'
import type { Spot } from './spots'
import { defaultSpot } from './spots'
import type { Scene } from './use-scenes'
import { scenesOf, useScenes } from './use-scenes'
import { windowAfter } from './window-state'

// the game's own screens of the two matches, taken on a 2560 wide screen with the app's demo account
const pictures = {
  '1v1': { loads: '/images/app/loading-1v1.webp', ends: '/images/app/results-1v1.webp' },
  '2v2': { loads: '/images/app/loading-2v2.webp', ends: '/images/app/results-2v2.webp' },
} as const

const screenNames = { loads: 'loading screen', ends: 'results screen' } as const

// every night is a 2v2 and then a 1v1, so the scenes and their pictures are the same at any rank
const modes = nightAt(defaultRank).matches.map(({ mode }) => mode)

const scenes = scenesOf(modes.length)

const shots = scenes.flatMap(({ matchIndex, moment }): Shot[] => {
  const mode = modes[matchIndex]

  if (mode === undefined) {
    return []
  }

  return [
    {
      key: `${mode}-${moment}`,
      picture: pictures[mode][moment],
      alt: `Brawlhalla's ${screenNames[moment]} of a ranked ${mode} with the app's cards on it`,
    },
  ]
})

const steps = scenes.map(({ matchIndex, moment }) => ({ mode: modes[matchIndex] ?? '', moment }))

// the app's window is as large as the page's type, and never too tall for the screen it is on. a phone gives it
// the page's width
const windowUnit = '[--u:calc(100cqw/400)] lg:[--u:min(calc(1rem/15),calc((100svh-13rem)/620))]'

// close to the cards, as they are what the page is about. a phone is closest
const framing = '[--zoom:4.2] sm:[--zoom:2.6] lg:[--zoom:2.15]'

type SceneCardsProps = { match: NightMatch; moment: Scene['moment']; isKnown: boolean }

function SceneCards({ match, moment, isKnown }: SceneCardsProps) {
  if (moment === 'ends') {
    return <ResultCard match={match} />
  }

  if (match.mode === '1v1') {
    return <SoloCard match={match} isKnown={isKnown} />
  }

  return (
    <>
      <TeamCard match={match} isKnown={isKnown} />
      {match.teammate ? <TeammateCard teammate={match.teammate} tier={match.tier} /> : null}
    </>
  )
}

// the whole app at work: its cards over the game as a night of ranked plays, and its window keeping the score
export function AppStage() {
  const [spot, setSpot] = useState<Spot>(defaultSpot)
  const [rank, setRank] = useState<Rank>(defaultRank)
  const night = useMemo(() => nightAt(rank), [rank])
  const { step, isKnown, isPlaying, pick } = useScenes(scenes)
  const scene = scenes[step]
  const match = scene ? night.matches[scene.matchIndex] : undefined

  if (scene === undefined || match === undefined) {
    return null
  }

  // the window hears of a match when its results are on the screen
  const endedCount = scene.matchIndex + (scene.moment === 'ends' ? 1 : 0)

  return (
    <div className="grid gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-col">
        <GameScreen
          shots={shots}
          shownIndex={step}
          spot={spot}
          framing={framing}
          className="max-sm:-mx-6 max-sm:aspect-[4/3] max-sm:rounded-none sm:max-lg:aspect-video lg:flex-1"
        >
          <SceneCards key={`${rank}-${step}`} match={match} moment={scene.moment} isKnown={isKnown} />
        </GameScreen>
        <div className="flex flex-wrap items-start gap-x-7 gap-y-4 pt-3">
          <Steps steps={steps} step={step} isPlaying={isPlaying} onPick={pick} />
          <RankPicker rank={rank} onRank={setRank} />
        </div>
      </div>
      <div className="max-lg:@container max-lg:max-w-[26rem]">
        <div className={windowUnit}>
          <AppWindow state={windowAfter(night, endedCount)} spot={spot} onSpot={setSpot} />
        </div>
      </div>
    </div>
  )
}
