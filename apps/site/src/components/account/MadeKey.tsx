import { useState } from 'react'
import { statLabel } from '../player/player-styles'
import { useWholeInView } from '../use-whole-in-view'
import { quietButtonStyle, rowButtonStyle } from './account-styles'
import { CopyButton } from './CopyButton'
import { FirstRequest, requestText } from './FirstRequest'

// a phone has no room for the buttons beside the name, there they come after the key
const belowKeyOnPhones = 'order-2 max-sm:mt-2 sm:order-none'

type MadeKeyProps = { name: string; secret: string; onDone: () => void }

// the key's row in the list, opened up for the only time the whole key can be read. it closes into a plain row
export function MadeKey({ name, secret, onDone }: MadeKeyProps) {
  const [hasCopied, setHasCopied] = useState(false)
  const [isLeavingUncopied, setIsLeavingUncopied] = useState(false)
  const block = useWholeInView<HTMLLIElement>()
  const noteCopy = () => setHasCopied(true)

  // a first press without a copy only asks, the key can't be shown again
  function finish() {
    if (hasCopied || isLeavingUncopied) {
      onDone()

      return
    }

    setIsLeavingUncopied(true)
  }

  return (
    <li ref={block} className="scroll-my-4 rounded-md bg-white/[0.05] px-3 pb-3" onCopy={noteCopy}>
      <div className="flex min-h-12 flex-wrap items-center gap-x-3">
        <span className="min-w-0 flex-1 truncate py-3 font-semibold text-strong sm:w-40 sm:flex-none">{name}</span>
        <span className={`whitespace-nowrap sm:flex-1 ${statLabel}`}>Shown once</span>
        <code className="order-1 block basis-full font-mono text-[0.9375rem] break-all text-strong select-all sm:order-3 sm:text-xl">
          {secret}
        </code>
        <span className="order-2 flex-1 sm:hidden" />
        <button
          type="button"
          onClick={finish}
          className={`${belowKeyOnPhones} ${isLeavingUncopied && !hasCopied ? `${rowButtonStyle} text-red-400!` : quietButtonStyle}`}
        >
          {isLeavingUncopied && !hasCopied ? 'Close without copying' : 'Done'}
        </button>
        {/* last in the row, where Create was: a second press there copies and can't close the key */}
        <CopyButton
          text={secret}
          label="Copy key"
          className={`${belowKeyOnPhones} ${rowButtonStyle}`}
          isNextStep
          onCopied={noteCopy}
        />
      </div>
      <div className="mt-3 flex items-start gap-3 border-t border-line/40 pt-2">
        <div className="min-w-0 flex-1">
          <FirstRequest secret={secret} />
        </div>
        <CopyButton
          text={requestText(secret)}
          label="Copy request"
          className={`mt-1 ${quietButtonStyle}`}
          onCopied={noteCopy}
        />
      </div>
    </li>
  )
}
