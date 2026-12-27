import type { Match, OverlayName, Overlays } from '@brawltome/match-drawing'
import { OVERLAY_LABELS, prefersStill } from '@brawltome/match-drawing'
import type { ReactNode } from 'react'
import { memo, useId, useMemo } from 'react'
import type { SoundControl } from '../hooks/use-match-sound'
import type { Playback } from '../hooks/use-playback'
import type { Knockout } from '../knockouts'
import type { Sample, SampleOf } from '../samples'
import { sampler } from '../samples'
import type { FightMoment } from '../video/moments'
import { BarMenu } from './BarMenu'
import type { CameraMode } from './Controls'
import { Corner } from './Hud'
import { InputDisplay } from './InputDisplay'
import { ViewIcon } from './icons'
import { KnockoutLine } from './KnockoutLine'
import { SoundBars } from './SoundMenu'
import { SpeedChoices } from './SpeedMenu'
import type { Switch } from './Tile'
import { ChoiceTile, SwitchTile } from './Tile'

// what the page draws over the match itself, with a switch of its own
export type PageOverlay = Switch

// draws what an overlay adds to a moment, or the moment as a camera shows it
export type DrawSample = (canvas: HTMLCanvasElement, name: OverlayName | 'page', sample: Sample) => boolean
export type DrawCamera = (canvas: HTMLCanvasElement, camera: CameraMode) => boolean

type ViewMenuProps = {
  match: Match
  knockouts: Knockout[]
  moments: FightMoment[]
  drawSample: DrawSample
  drawCamera: DrawCamera
  overlayNames: OverlayName[]
  playback: Playback
  camera: CameraMode
  onCameraChange: (camera: CameraMode) => void
  overlays: Overlays
  onOverlaysChange: (overlays: Overlays) => void
  pageOverlay: PageOverlay | undefined
  // shown here where the bar has no room for the sound's own button
  sound: SoundControl | undefined
}

const cameras: Array<{ value: CameraMode; label: string }> = [
  { value: 'game', label: 'Game' },
  { value: 'stage', label: 'Whole stage' },
]

type OverlayGroup = 'game' | 'analysis'

// what the game shows in its own replays, and what it never does
const groupOf: Record<OverlayName, OverlayGroup> = {
  hud: 'game',
  names: 'game',
  knockouts: 'game',
  shake: 'game',
  sidekicks: 'game',
  inputs: 'analysis',
  trail: 'analysis',
  path: 'analysis',
  hitboxes: 'analysis',
  stage: 'analysis',
  hurtboxes: 'analysis',
  launches: 'analysis',
  stun: 'analysis',
}

type SectionProps = { title: string; action?: ReactNode; className?: string; children: ReactNode }

function Section({ title, action, className = '', children }: SectionProps) {
  const titleId = useId()

  return (
    <div className={`btv-view-section ${className}`} role="group" aria-labelledby={titleId}>
      <div className="btv-view-title">
        <span id={titleId}>{title}</span>
        {action}
      </div>
      {children}
    </div>
  )
}

type OverlayTilesProps = Omit<ViewMenuProps, 'overlayNames' | 'pageOverlay' | 'moments'> & {
  title: string
  names: OverlayName[]
  sampleFor: SampleOf
  children?: ReactNode
}

// what the page lays over the stage rather than draws on it, laid over the picture the same way
const LaidOver = memo(function LaidOver({
  name,
  sample,
  match,
  knockouts,
}: Pick<OverlayTilesProps, 'match' | 'knockouts'> & {
  name: OverlayName
  sample: Sample
}) {
  const { step, slots } = sample
  const [killer, victim] = slots

  if (name === 'hud') {
    // two at most, as a picture has no room for a whole 2v2
    return <Corner match={{ ...match, teams: [slots] }} knockouts={knockouts} step={step} />
  }

  if (name === 'inputs') {
    return <InputDisplay match={{ ...match, teamOrder: slots.slice(0, 1) }} step={step} />
  }

  if (name === 'knockouts' && killer !== undefined && victim !== undefined) {
    return <KnockoutLine match={match} banner={{ step, killer, victim, landed: 1, alpha: 1 }} />
  }

  return null
})

// a group of overlays, each a picture of this match with that overlay on it, and a way to switch them all
function OverlayTiles(props: OverlayTilesProps) {
  const { title, names, overlays, onOverlaysChange, match, knockouts, sampleFor, drawSample, children } = props

  if (names.length === 0 && !children) {
    return null
  }

  const areAllOn = names.every((name) => overlays[name])
  const all = Object.fromEntries(names.map((name) => [name, !areAllOn]))

  const switchAll = (
    <button
      type="button"
      className="btv-view-all"
      aria-label={`${title}: ${areAllOn ? 'hide all' : 'show all'}`}
      onClick={() => onOverlaysChange({ ...overlays, ...all })}
    >
      {areAllOn ? 'Hide all' : 'Show all'}
    </button>
  )

  return (
    <Section title={title} action={names.length > 1 ? switchAll : undefined}>
      <div className="btv-tiles">
        {names.map((name) => {
          const sample = sampleFor(name)

          return (
            <SwitchTile
              key={name}
              label={OVERLAY_LABELS[name]}
              isOn={overlays[name]}
              onChange={(isOn) => onOverlaysChange({ ...overlays, [name]: isOn })}
              draw={(canvas) => drawSample(canvas, name, sample)}
            >
              <LaidOver name={name} sample={sample} match={match} knockouts={knockouts} />
            </SwitchTile>
          )
        })}
        {children}
      </div>
    </Section>
  )
}

function ViewChoices(props: ViewMenuProps) {
  const { match, moments, overlayNames, camera, onCameraChange, pageOverlay, sound, drawCamera, drawSample } = props
  const sampleFor = useMemo(() => sampler(match, moments), [match, moments])
  // the screen never shakes for someone who asked for less motion, so they have nothing to switch
  const switchable = overlayNames.filter((name) => name !== 'shake' || !prefersStill())
  const namesIn = (group: OverlayGroup) => switchable.filter((name) => groupOf[name] === group)

  return (
    <>
      <Section title="Speed" className="btv-view-speed">
        <SpeedChoices playback={props.playback} />
      </Section>
      <Section title="Camera">
        <div className="btv-tiles">
          {cameras.map(({ value, label }) => (
            <ChoiceTile
              key={value}
              label={label}
              isChosen={camera === value}
              onChoose={() => onCameraChange(value)}
              draw={(canvas) => drawCamera(canvas, value)}
            />
          ))}
        </div>
      </Section>
      {sound ? (
        <Section title="Sound" className="btv-view-sound">
          <SoundBars {...sound} />
        </Section>
      ) : null}
      <OverlayTiles {...props} sampleFor={sampleFor} title="In the game" names={namesIn('game')} />
      <OverlayTiles {...props} sampleFor={sampleFor} title="Analysis" names={namesIn('analysis')}>
        {pageOverlay ? (
          <SwitchTile {...pageOverlay} draw={(canvas) => drawSample(canvas, 'page', sampleFor('page'))} />
        ) : null}
      </OverlayTiles>
    </>
  )
}

// the camera, the speed and sound on a narrow viewer, and what is drawn over the match, behind one button
export function ViewMenu(props: ViewMenuProps) {
  return (
    <BarMenu name="View" face={<ViewIcon />} className="btv-view">
      {() => <ViewChoices {...props} />}
    </BarMenu>
  )
}
