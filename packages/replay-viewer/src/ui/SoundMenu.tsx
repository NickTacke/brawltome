import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import {
  atPercent,
  musicAtPercent,
  musicPercentOf,
  musicToggled,
  muteToggled,
  percentOf,
} from '../hooks/sound-settings'
import type { SoundControl } from '../hooks/use-match-sound'
import { BarMenu } from './BarMenu'
import { MusicIcon, SoundIcon } from './icons'
import { useSlide } from './slide'

type FillStyle = CSSProperties & { '--btv-fill': string }

type SoundBarProps = {
  label: string
  // the mute beside the bar
  mute: { label: string; icon: ReactNode; onPress: () => void }
  percent: number
  onPercent: (percent: number) => void
  // how loud it is right now, 0 to 1 of what it could be
  levelOf: () => number
}

// the level moves every frame, so it goes to the bar's style and never draws the menu again
function useLevel(levelOf: () => number) {
  const barRef = useRef<HTMLDivElement>(null)
  const levelRef = useRef(levelOf)

  useEffect(() => {
    levelRef.current = levelOf
  }, [levelOf])

  useEffect(() => {
    let frame = requestAnimationFrame(function show() {
      barRef.current?.style.setProperty('--btv-level', levelRef.current().toFixed(3))
      frame = requestAnimationFrame(show)
    })

    return () => cancelAnimationFrame(frame)
  }, [])

  return barRef
}

// a volume to drag anywhere on, with the sound itself moving in it
function SoundBar({ label, mute, percent, onPercent, levelOf }: SoundBarProps) {
  const barRef = useLevel(levelOf)
  const slide = useSlide(percent, onPercent)
  const style: FillStyle = { '--btv-fill': `${percent}%` }

  return (
    <div className="btv-sound-row">
      <button type="button" className="btv-button btv-icon-button" aria-label={mute.label} onClick={mute.onPress}>
        {mute.icon}
      </button>
      <div ref={barRef} className="btv-sound-bar" style={style} {...slide}>
        <span className="btv-sound-name" aria-hidden="true">
          <span>{label}</span>
          <span>{percent}</span>
        </span>
        <input
          type="range"
          aria-label={`${label} volume`}
          min={0}
          max={100}
          value={percent}
          onChange={(event) => onPercent(Number(event.currentTarget.value))}
        />
      </div>
    </div>
  )
}

// how loud the game is, and its music within that
export function SoundBars({ settings, onChange, levels }: SoundControl) {
  const { isOn, hasMusic } = settings

  return (
    <div className="btv-sound-bars">
      <SoundBar
        label="Sound"
        mute={{
          label: isOn ? 'Mute' : 'Unmute',
          icon: <SoundIcon isOn={isOn} />,
          onPress: () => onChange(muteToggled(settings)),
        }}
        percent={percentOf(settings)}
        onPercent={(percent) => onChange(atPercent(settings, percent))}
        levelOf={() => levels().sound}
      />
      <SoundBar
        label="Music"
        mute={{
          label: hasMusic ? 'Mute the music' : 'Unmute the music',
          icon: <MusicIcon isOn={hasMusic} />,
          onPress: () => onChange(musicToggled(settings)),
        }}
        percent={musicPercentOf(settings)}
        onPercent={(percent) => onChange(musicAtPercent(settings, percent))}
        levelOf={() => levels().music}
      />
    </div>
  )
}

// a click mutes, as the bars show by themselves under a mouse. a touch or a key opens them
export function SoundMenu({ sound }: { sound: SoundControl }) {
  const { settings, onChange } = sound
  const { isOn } = settings

  return (
    <BarMenu
      name="Sound"
      value={isOn ? 'on' : 'off'}
      face={<SoundIcon isOn={isOn} />}
      className="btv-sound"
      onMousePress={() => onChange(muteToggled(settings))}
    >
      <SoundBars {...sound} />
    </BarMenu>
  )
}
