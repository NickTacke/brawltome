import type { AccountApiKeyContract } from '@brawltome/contracts'
import { useState } from 'react'
import { formatDay } from '../../lib'
import { sectionTitle } from '../player/player-styles'
import type { ApiKeyState } from './account-model'
import { mainButtonStyle, sideButtonStyle } from './account-styles'
import { NewApiKey } from './NewApiKey'
import { useApiKey } from './use-api-key'

const docsUrl = 'https://api.brawltome.app/docs'

type Question = 'replace' | 'delete'

const questions: Record<Question, { text: string; confirm: string }> = {
  replace: { text: 'The key you use now stops working right away.', confirm: 'Replace key' },
  delete: { text: 'Anything that uses this key stops working right away.', confirm: 'Delete key' },
}

function KeyFacts({ apiKey }: { apiKey: AccountApiKeyContract }) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-8 gap-y-1">
      <span className="font-mono text-[0.9375rem] text-strong">{apiKey.prefix}…</span>
      <span className="text-sm text-soft">Created {formatDay(apiKey.createdAt)}</span>
      <span className="numeric text-sm text-soft">
        <span className="font-bold text-strong">{apiKey.filesToday}</span> of {apiKey.dailyFileLimit} replays today
      </span>
    </div>
  )
}

type CurrentKeyProps = {
  apiKey: AccountApiKeyContract
  isBusy: boolean
  onReplace: () => Promise<void>
  onDelete: () => Promise<void>
}

function CurrentKey({ apiKey, isBusy, onReplace, onDelete }: CurrentKeyProps) {
  const [question, setQuestion] = useState<Question | null>(null)

  if (question) {
    const confirm = question === 'replace' ? onReplace : onDelete

    return (
      <div className="flex min-h-10 flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-60 text-text">{questions[question].text}</p>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void confirm().then(() => setQuestion(null))}
          className={mainButtonStyle}
        >
          {questions[question].confirm}
        </button>
        <button type="button" disabled={isBusy} onClick={() => setQuestion(null)} className={sideButtonStyle}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="flex min-h-10 flex-wrap items-center gap-3">
      <KeyFacts apiKey={apiKey} />
      <button type="button" onClick={() => setQuestion('replace')} className={sideButtonStyle}>
        Replace
      </button>
      <button type="button" onClick={() => setQuestion('delete')} className={sideButtonStyle}>
        Delete
      </button>
    </div>
  )
}

function ApiKey({ state }: { state: Extract<ApiKeyState, { status: 'loaded' }> }) {
  const { apiKey, newKey, isBusy, hasFailed, create, remove, hideNewKey } = useApiKey(state)

  return (
    <>
      {hasFailed && (
        <p role="alert" className="mb-3 text-sm font-medium text-red-400">
          That didn't work. Please try again.
        </p>
      )}
      {newKey && <NewApiKey apiKey={newKey} onDone={hideNewKey} />}
      {!newKey && apiKey && <CurrentKey apiKey={apiKey} isBusy={isBusy} onReplace={create} onDelete={remove} />}
      {!newKey && !apiKey && (
        <button type="button" disabled={isBusy} onClick={() => void create()} className={sideButtonStyle}>
          Create key
        </button>
      )}
    </>
  )
}

export function ApiKeySection({ state }: { state: ApiKeyState }) {
  return (
    <section>
      <div className="flex items-center justify-between gap-4">
        <h2 className={sectionTitle}>Replay API</h2>
        <a
          href={docsUrl}
          className="text-sm font-semibold text-soft underline-offset-4 transition-colors hover:text-strong hover:underline"
        >
          Read the docs
        </a>
      </div>
      <p className="mt-1 text-soft">
        Send a replay from your own site or bot and get the match back as data. Up to 100 replays a day.
      </p>
      <div className="mt-4">
        {state.status === 'failed' ? (
          <p className="text-soft">Your key couldn't be loaded. Reload the page to try again.</p>
        ) : (
          <ApiKey state={state} />
        )}
      </div>
    </section>
  )
}
