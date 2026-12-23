import type { AccountApiContract } from '@brawltome/contracts'
import { MAX_API_KEYS } from '@brawltome/contracts'
import { ArrowUpRight, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ApiKeyRow } from './ApiKeyRow'
import { ApiUsage } from './ApiUsage'
import type { ApiState } from './account-model'
import { buttonStyle, listStyle, quietButtonStyle, sectionTitleStyle } from './account-styles'
import { FirstRequest } from './FirstRequest'
import { MadeKey } from './MadeKey'
import { NewKeyForm } from './NewKeyForm'
import { useApiKeys } from './use-api-keys'

const docsUrl = 'https://api.brawltome.app/docs'

function DocsLink() {
  return (
    <a href={docsUrl} className={quietButtonStyle}>
      Docs
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
    </a>
  )
}

function LoadedKeys({ loadedApi }: { loadedApi: AccountApiContract }) {
  const { api, secret, failed, forgetFailure, forgetSecret, create, remove } = useApiKeys(loadedApi)
  const [isNaming, setIsNaming] = useState(false)
  const newKeyButton = useRef<HTMLButtonElement>(null)
  const made = secret === null ? undefined : api.keys.at(-1)
  const isFull = api.keys.length >= MAX_API_KEYS
  const keyCount = api.keys.length
  const lastKeyCount = useRef(keyCount)

  // a deleted key takes the row that had the focus with it
  useEffect(() => {
    if (keyCount < lastKeyCount.current) {
      newKeyButton.current?.focus({ focusVisible: false })
    }

    lastKeyCount.current = keyCount
  }, [keyCount])

  async function createKey(name: string) {
    if (await create(name)) {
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
      forgetFailure()
    })
  }

  return (
    <>
      <div className="flex h-11 items-center gap-2">
        <h2 className={`flex-1 ${sectionTitleStyle}`}>API keys</h2>
        <DocsLink />
        {isFull ? (
          <span className="px-2 text-sm text-soft">
            {MAX_API_KEYS} of {MAX_API_KEYS}
          </span>
        ) : (
          <button
            type="button"
            ref={newKeyButton}
            disabled={isNaming || made !== undefined}
            onClick={() => setIsNaming(true)}
            className={buttonStyle}
          >
            <Plus className="-ml-0.5 size-4" aria-hidden="true" />
            New key
          </button>
        )}
      </div>
      <div className="mt-3 space-y-3">
        <ul className={listStyle}>
          {api.keys.map((apiKey) =>
            apiKey.id === made?.id && secret !== null ? (
              <MadeKey key={apiKey.id} name={apiKey.name} secret={secret} onDone={() => close(forgetSecret)} />
            ) : (
              <ApiKeyRow
                key={apiKey.id}
                apiKey={apiKey}
                hasFailed={failed === 'delete'}
                onDelete={() => void remove(apiKey.id)}
              />
            ),
          )}
          {isNaming && (
            <NewKeyForm
              hasFailed={failed === 'create'}
              onCreate={(name) => void createKey(name)}
              onClose={stopNaming}
            />
          )}
        </ul>
        {api.keys.length === 0 && <FirstRequest />}
        {api.usage.map((usage) => (
          <ApiUsage key={usage.area} usage={usage} />
        ))}
      </div>
    </>
  )
}

export function ApiKeys({ state }: { state: ApiState }) {
  if (state.status === 'loaded') {
    return (
      <section>
        <LoadedKeys loadedApi={state.api} />
      </section>
    )
  }

  return (
    <section>
      <h2 className={sectionTitleStyle}>API keys</h2>
      <p className="mt-2 text-soft">Couldn't load your keys</p>
    </section>
  )
}
