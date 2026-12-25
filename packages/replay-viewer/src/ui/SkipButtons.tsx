import type { ReactNode } from 'react'
import type { Skip } from '../hooks/skips'
import { NextIcon, PreviousIcon } from './icons'

type SkipButtonProps = { label: string; keyName: string; isOn: boolean; onPress: () => void; children: ReactNode }

// not disabled at the last one, as that would take the keyboard's focus off it
function SkipButton({ label, keyName, isOn, onPress, children }: SkipButtonProps) {
  return (
    <button
      type="button"
      className="btv-button btv-icon-button"
      aria-label={label}
      aria-disabled={!isOn}
      title={`${label} (${keyName})`}
      onClick={() => isOn && onPress()}
    >
      {children}
    </button>
  )
}

export function SkipButtons({ skip }: { skip: Skip }) {
  return (
    <div className="btv-skips">
      <SkipButton label={skip.previousLabel} keyName="P" isOn={skip.hasPrevious} onPress={() => skip.onSkip(-1)}>
        <PreviousIcon />
      </SkipButton>
      <SkipButton label={skip.nextLabel} keyName="N" isOn={skip.hasNext} onPress={() => skip.onSkip(1)}>
        <NextIcon />
      </SkipButton>
    </div>
  )
}
