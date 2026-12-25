import type { MouseEvent, ReactNode } from 'react'
import type { Skip } from '../hooks/skips'
import { NextIcon, PreviousIcon } from './icons'
import { pressKeepingFocus } from './StageNote'

type SkipButtonProps = { label: string; keyName: string; isOn: boolean; onPress: () => void; children: ReactNode }

const stay = () => undefined

// not disabled at the last one, as that would take the keyboard's focus off it
function SkipButton({ label, keyName, isOn, onPress, children }: SkipButtonProps) {
  // a press by key keeps the focus, so Enter goes on skipping. after a click Space plays and pauses again
  const press = (event: MouseEvent<HTMLButtonElement>) => {
    const skip = isOn ? onPress : stay

    return event.detail > 0 ? pressKeepingFocus(event.currentTarget, skip) : skip()
  }

  return (
    <button
      type="button"
      className="btv-button btv-icon-button"
      aria-label={label}
      aria-disabled={!isOn}
      title={`${label} (${keyName})`}
      onClick={press}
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
