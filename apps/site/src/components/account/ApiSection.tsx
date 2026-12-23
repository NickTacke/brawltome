import type { AccountApiContract, ApiUsageContract } from '@brawltome/contracts'
import { MAX_API_KEYS } from '@brawltome/contracts'
import { useState } from 'react'
import { formatWhole } from '../../lib'
import { sectionTitle } from '../player/player-styles'
import { ApiKeyRow } from './ApiKeyRow'
import type { ApiState } from './account-model'
import { sideButtonStyle } from './account-styles'
import { NewKeyForm } from './NewKeyForm'
import { NewKeySecret } from './NewKeySecret'
import { useApiKeys } from './use-api-keys'

const docsUrl = 'https://api.brawltome.app/docs'

const areaNames: Record<ApiUsageContract['area'], string> = { replays: 'Replays' }

// what the account's keys used together, one line for each part of the api
function UsageToday({ usage }: { usage: ApiUsageContract[] }) {
  return (
    <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
      {usage.map(({ area, usedToday, dailyLimit }) => (
        <div key={area}>
          <dt className="text-sm text-soft">{areaNames[area]} today</dt>
          <dd className="mt-0.5 numeric text-soft">
            <span className="text-lg font-bold text-strong">{formatWhole(usedToday)}</span> of {formatWhole(dailyLimit)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function ApiKeys({ loadedApi }: { loadedApi: AccountApiContract }) {
  const { api, secret, isBusy, hasFailed, create, remove, hideSecret } = useApiKeys(loadedApi)
  const [isNaming, setIsNaming] = useState(false)
  const canAdd = !isNaming && secret === null && api.keys.length < MAX_API_KEYS

  return (
    <>
      {hasFailed && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-400">
          That didn't work. Please try again.
        </p>
      )}
      {api.keys.length > 0 && <UsageToday usage={api.usage} />}
      {api.keys.length > 0 && (
        <ul className="mt-3 divide-y divide-line/30 border-y border-line/40">
          {api.keys.map((apiKey) => (
            <ApiKeyRow key={apiKey.id} apiKey={apiKey} isBusy={isBusy} onDelete={() => remove(apiKey.id)} />
          ))}
        </ul>
      )}
      <div className="mt-4">
        {secret && <NewKeySecret secret={secret} onDone={hideSecret} />}
        {isNaming && <NewKeyForm isBusy={isBusy} onCreate={create} onClose={() => setIsNaming(false)} />}
        {canAdd && (
          <button type="button" onClick={() => setIsNaming(true)} className={sideButtonStyle}>
            New key
          </button>
        )}
      </div>
    </>
  )
}

export function ApiSection({ state }: { state: ApiState }) {
  return (
    <section>
      <div className="flex items-center justify-between gap-4">
        <h2 className={sectionTitle}>API</h2>
        <a
          href={docsUrl}
          className="text-sm font-semibold text-soft underline-offset-4 transition-colors hover:text-strong hover:underline"
        >
          Read the docs
        </a>
      </div>
      <p className="mt-1 text-soft">Use BrawlTome in your own site, bot or tool.</p>
      {state.status === 'failed' ? (
        <p className="mt-4 text-soft">Your keys couldn't be loaded. Reload the page to try again.</p>
      ) : (
        <ApiKeys loadedApi={state.api} />
      )}
    </section>
  )
}
