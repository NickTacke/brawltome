import { useState } from 'react'
import { raisedButtonStyle } from '../button-styles'
import { installerUrl } from './download'
import { useIsOnWindows } from './use-is-on-windows'

function NextStep({ isStart }: { isStart: boolean }) {
  return (
    <p
      role="status"
      className={`max-w-[30rem] text-sm leading-snug text-text ${isStart ? 'text-left' : 'md:text-right'}`}
    >
      Windows asks once: <b className="text-strong">More info</b>, <b className="text-strong">Run anyway</b>.
    </p>
  )
}

function OtherDevice() {
  return (
    <p className="flex min-h-11 items-center text-soft">
      <span>
        Open <b className="text-strong">brawltome.app/app</b> on your PC.
      </span>
    </p>
  )
}

// at a line's start the button comes first, at its end last
export function DownloadRow({ isStart = false }: { isStart?: boolean }) {
  const [hasStarted, setHasStarted] = useState(false)
  const isOnWindows = useIsOnWindows()

  if (!isOnWindows) {
    return <OtherDevice />
  }

  return (
    <div className={`flex items-center gap-x-4 gap-y-3 max-md:flex-wrap ${isStart ? '' : 'md:flex-row-reverse'}`}>
      <a href={installerUrl} onClick={() => setHasStarted(true)} className={`${raisedButtonStyle} shrink-0`}>
        Download
      </a>
      {hasStarted ? <NextStep isStart={isStart} /> : <p className="text-soft">Free</p>}
    </div>
  )
}
