import { use, useCallback, useState } from 'react'
import { LegendMark } from '../../LegendMark'
import type { ArtState } from '../replay/stills'
import { StillsContext } from '../replay/stills'
import { LegendPicture } from './LegendPicture'
import type { WaysProps } from './ways-props'

// the part of the stage a standing legend takes, so the whole body is in the picture with a little air
const stanceView = 230
// a portrait is this much of the place a whole body has
const portraitShare = '50%'

type PlayerArtProps = Pick<WaysProps, 'players' | 'replay'> & {
  slot: number
  // the step they stand at with nothing in hand. null shows their portrait, as for everybody in the panel then
  step: number | null
  // how wide their place is, as css. it is as high
  width: string
  // the way a whole body looks: the player at their enemies and those back at the player
  facesRight: boolean
}

// a player of the drawing: the whole legend in their skin and colours, standing as every legend does when a match
// opens. their portrait holds the place until the match's art has drawn them, and stays where it never does, so
// the place is never empty and nothing moves when the legend comes
export function PlayerArt({ players, replay, slot, step, width, facesRight }: PlayerArtProps) {
  const { canDraw, artState } = use(StillsContext)
  const [drawnIn, setDrawnIn] = useState<ArtState | null>(null)
  const noteDrawn = useCallback(() => setDrawnIn(artState), [artState])
  const player = players.find((own) => own.slot === slot)
  const stands = step !== null && canDraw && artState !== 'failed'
  const isStanding = stands && drawnIn === 'ready'

  if (!player) {
    return null
  }

  return (
    <span className="pointer-events-none relative grid aspect-square flex-none place-items-center" style={{ width }}>
      <span
        className={`transition-opacity duration-150 ${isStanding ? 'opacity-0' : ''}`}
        style={{ width: portraitShare }}
      >
        <LegendMark player={player} slot={slot} className="aspect-square w-full rounded-md" isDecorative />
      </span>
      {stands ? (
        <span className={`absolute inset-0 transition-opacity duration-150 ${isStanding ? '' : 'opacity-0'}`}>
          <LegendPicture
            replay={replay}
            slot={slot}
            step={step}
            facesRight={facesRight}
            viewSize={stanceView}
            onDrawn={noteDrawn}
          />
        </span>
      ) : null}
    </span>
  )
}
