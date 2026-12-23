import type { AccountApiContract, ApiUsageContract } from '@brawltome/contracts'
import { MAX_API_KEYS } from '@brawltome/contracts'
import { ArrowUpRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { formatWhole } from '../../lib'
import { ApiKeyRow, NewApiKeyRow } from './ApiKeyRow'
import type { ApiState } from './account-model'
import { buttonStyle, listRowStyle, listStyle, sectionStyle, sectionTitleStyle } from './account-styles'
import { NewKeyForm } from './NewKeyForm'
import { useApiKeys } from './use-api-keys'

const docsUrl = 'https://api.brawltome.app/docs'

const areaNames: Record<ApiUsageContract['area'], string> = { replays: 'Replays today' }

// what all keys of the account used together
function UsageRow({ usage }: { usage: ApiUsageContract }) {
  const { area, usedToday, dailyLimit } = usage
  const usedShare = Math.min(usedToday / dailyLimit, 1)

  return (
    <li className={listRowStyle}>
      <span className="text-text max-sm:flex-1 sm:w-52 sm:shrink-0">{areaNames[area]}</span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-line/70 max-sm:hidden" aria-hidden="true">
        <span className="block h-full rounded-full bg-text" style={{ width: `${usedShare * 100}%` }} />
      </span>
      <span className="numeric whitespace-nowrap text-soft sm:w-24 sm:text-right">
        <span className="font-bold text-strong">{formatWhole(usedToday)}</span> / {formatWhole(dailyLimit)}
      </span>
    </li>
  )
}

function KeyList({ loadedApi }: { loadedApi: AccountApiContract }) {
  const { api, secret, isBusy, hasFailed, create, remove } = useApiKeys(loadedApi)
  const [isNaming, setIsNaming] = useState(false)
  const newestId = api.keys.at(-1)?.id

  async function createKey(name: string) {
    if (await create(name)) {
      setIsNaming(false)
    }
  }

  return (
    <div className="space-y-3">
      {hasFailed && (
        <p role="alert" className="text-sm font-medium text-red-400">
          That didn't work. Try again.
        </p>
      )}
      {api.keys.length > 0 && (
        <ul className={listStyle}>
          {api.keys.map((apiKey) =>
            secret !== null && apiKey.id === newestId ? (
              <NewApiKeyRow key={apiKey.id} apiKey={apiKey} secret={secret} />
            ) : (
              <ApiKeyRow key={apiKey.id} apiKey={apiKey} isBusy={isBusy} onDelete={() => void remove(apiKey.id)} />
            ),
          )}
          {api.usage.map((usage) => (
            <UsageRow key={usage.area} usage={usage} />
          ))}
        </ul>
      )}
      {isNaming && (
        <NewKeyForm isBusy={isBusy} onCreate={(name) => void createKey(name)} onClose={() => setIsNaming(false)} />
      )}
      {!isNaming && api.keys.length < MAX_API_KEYS && (
        <button type="button" onClick={() => setIsNaming(true)} className={buttonStyle}>
          <Plus className="-ml-0.5 size-4" aria-hidden="true" />
          New key
        </button>
      )}
    </div>
  )
}

export function ApiKeys({ state }: { state: ApiState }) {
  return (
    <section className={sectionStyle}>
      <div className="flex items-center justify-between lg:block">
        <h2 className={sectionTitleStyle}>API keys</h2>
        <a
          href={docsUrl}
          className="inline-flex items-center gap-1 text-sm font-semibold text-soft transition-colors hover:text-strong"
        >
          Docs
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </a>
      </div>
      {state.status === 'failed' ? (
        <p className="text-soft lg:leading-12">Couldn't load your keys</p>
      ) : (
        <KeyList loadedApi={state.api} />
      )}
    </section>
  )
}
