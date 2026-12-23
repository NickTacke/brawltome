import type { AccountApiContract } from '@brawltome/contracts'
import { MAX_API_KEYS } from '@brawltome/contracts'
import { ArrowUpRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { ApiKeyRow, NewSecret } from './ApiKeyRow'
import { ApiUsage } from './ApiUsage'
import type { ApiState } from './account-model'
import { buttonStyle, listStyle, quietButtonStyle, sectionTitleStyle, sheetStyle } from './account-styles'
import { FirstRequest } from './FirstRequest'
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
  const { api, secret, isBusy, hasFailed, create, remove } = useApiKeys(loadedApi)
  const [isNaming, setIsNaming] = useState(false)
  const newest = secret === null ? undefined : api.keys.at(-1)

  async function createKey(name: string) {
    if (await create(name)) {
      setIsNaming(false)
    }
  }

  return (
    <>
      <div>
        <div className="flex h-11 items-center gap-2">
          <h2 className={`flex-1 ${sectionTitleStyle}`}>API keys</h2>
          <DocsLink />
          {api.keys.length < MAX_API_KEYS && (
            <button type="button" disabled={isNaming} onClick={() => setIsNaming(true)} className={buttonStyle}>
              <Plus className="-ml-0.5 size-4" aria-hidden="true" />
              New key
            </button>
          )}
        </div>
        <div className="mt-3 space-y-3">
          {hasFailed && (
            <p role="alert" className="text-sm font-medium text-red-400">
              That didn't work. Try again.
            </p>
          )}
          {isNaming && (
            <NewKeyForm isBusy={isBusy} onCreate={(name) => void createKey(name)} onClose={() => setIsNaming(false)} />
          )}
          <ul className={listStyle}>
            {api.keys.map((apiKey) => (
              <ApiKeyRow
                key={apiKey.id}
                apiKey={apiKey}
                isNew={apiKey.id === newest?.id}
                isBusy={isBusy}
                onDelete={() => void remove(apiKey.id)}
              />
            ))}
          </ul>
        </div>
      </div>
      <div className="space-y-6">
        {secret !== null && newest && <NewSecret name={newest.name} secret={secret} />}
        {api.keys.length === 0 && <FirstRequest />}
        {api.keys.length > 0 && api.usage.map((usage) => <ApiUsage key={usage.area} usage={usage} />)}
      </div>
    </>
  )
}

export function ApiKeys({ state }: { state: ApiState }) {
  if (state.status === 'loaded') {
    return (
      <section className={sheetStyle}>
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
