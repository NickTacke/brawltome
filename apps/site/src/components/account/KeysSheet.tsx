import type { AccountApiContract } from '@brawltome/contracts'
import { MAX_API_KEYS } from '@brawltome/contracts/limits'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ApiUsage } from './ApiUsage'
import { FirstRequest } from './FirstRequest'
import { KeyList } from './KeyList'
import { KeysHead } from './KeysHead'
import type { KeyWritePorts } from './use-key-writes'
import { useKeyWrites } from './use-key-writes'

export function KeysSheet({ loadedApi, ports }: { loadedApi: AccountApiContract; ports: KeyWritePorts }) {
  const writes = useKeyWrites(loadedApi, ports)
  const { keys, usage } = writes.api
  const [isNaming, setIsNaming] = useState(false)
  const newKeyButton = useRef<HTMLButtonElement>(null)
  const lastKeyCount = useRef(keys.length)
  const isFull = keys.length >= MAX_API_KEYS

  // a deleted key takes the row that had the focus with it
  useEffect(() => {
    if (keys.length < lastKeyCount.current) {
      newKeyButton.current?.focus({ focusVisible: false })
    }

    lastKeyCount.current = keys.length
  }, [keys.length])

  // another tab filled the list, so there is no room for the key being named
  if (isFull && isNaming) {
    setIsNaming(false)
  }

  async function createKey(name: string) {
    if (await writes.create(name)) {
      setIsNaming(false)
    }
  }

  // the row that held the focus is gone or plain again, so the focus goes back to where a key starts
  function close(change: () => void) {
    flushSync(change)
    newKeyButton.current?.focus({ focusVisible: false })
  }

  function stopNaming() {
    close(() => {
      setIsNaming(false)
      writes.forgetFailure()
    })
  }

  function startNaming() {
    writes.forgetFailure()
    setIsNaming(true)
  }

  return (
    <>
      <KeysHead
        isFull={isFull}
        isBusy={isNaming || writes.made !== null}
        newKeyButton={newKeyButton}
        onStart={startNaming}
      />
      <div className="mt-3 space-y-3">
        <KeyList
          keys={keys}
          writes={writes}
          isNaming={isNaming}
          onCreate={(name) => void createKey(name)}
          onStopNaming={stopNaming}
          onCloseSecret={() => close(writes.forgetSecret)}
        />
        {keys.length === 0 && <FirstRequest />}
        {usage.map((areaUsage) => (
          <ApiUsage key={areaUsage.area} usage={areaUsage} />
        ))}
      </div>
    </>
  )
}
