import type { Moment } from '@brawltome/contracts'
import { useRef, useState } from 'react'
import { slotColour } from '../match-styles'
import { bodyPxOf } from '../stage/body-ring'
import { inFrame, unitInFrame, useStageView } from '../stage/play-camera'
import type { Pose } from '../stage/pose'
import type { StopCount } from '../stage/ReviewControls'
import { useStageBox } from '../stage/use-stage-box'
import type { CardSpace, Rect } from './callout-place'
import { lineToRing, placeCard } from './callout-place'
import { LeaderLine } from './LeaderLine'
import type { LanePlayer } from './lane-players'
import { ReviewCard } from './ReviewCard'

// the wide card is a low strip that fits over or under players standing apart across the middle of the stage
const uprightCard = 'w-64 p-3 @[40rem]:w-72'
const wideCard = 'w-[30rem] max-w-[calc(100%-1rem)] px-3 py-2'

type ReviewCalloutProps = {
  moment: Moment
  lanes: LanePlayer[]
  poses: Pose[]
  count: StopCount
  panel: CardSpace['panel']
  obstacles: Rect[]
}

export function ReviewCallout({ moment, lanes, poses, count, panel, obstacles }: ReviewCalloutProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [wideKey, setWideKey] = useState<string | null>(null)
  const isWide = wideKey === moment.key
  // the stop's hits decide how tall the card is
  const measured = useStageBox(cardRef, `${moment.key} ${isWide}`)
  // the card sits on the frame, not the stage, so players are placed where the camera shows them
  const { bodies, camera } = useStageView()
  const framed = poses.map((pose) => inFrame(pose, bodies.box, camera))
  const unitPx = measured ? measured.stage.width * unitInFrame(camera) : 0
  const body = bodyPxOf(bodies, unitPx)
  const space = measured ? { card: measured.element, stage: measured.stage, body, panel, obstacles } : null
  const place = space ? placeCard(framed, space, { victim: moment.victim, attacker: moment.attacker }) : null
  const hasNoPlace = place?.isOnStopPlayers ?? false

  // switched during render so the wide card is what gets painted
  if (hasNoPlace && !isWide) {
    setWideKey(moment.key)
  }

  const victim = framed.find((pose) => pose.slot === moment.victim && pose.isInPlay)
  const line = space && place && victim ? lineToRing(place, space, victim) : null

  return (
    <>
      {line ? <LeaderLine {...line} colour={slotColour(moment.victim)} /> : null}
      <div
        ref={cardRef}
        data-review-card
        // invisible for the one frame it takes to measure
        className={`pointer-events-none absolute z-30 ${isWide ? wideCard : uprightCard} rounded-lg bg-ink/90 ring-1 ring-line/70 backdrop-blur-sm ${place ? '' : 'invisible'}`}
        style={{ left: place?.x ?? 0, top: place?.y ?? 0 }}
      >
        <ReviewCard moment={moment} lanes={lanes} count={count} isWide={isWide} />
      </div>
    </>
  )
}
