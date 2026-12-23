import type { AccountApiContract, AccountApiKeyContract, ApiUsageContract } from '@brawltome/contracts'
import { MAX_API_KEYS } from '@brawltome/contracts'
import { Trash2 } from 'lucide-react'
import type { ReactNode, SubmitEvent } from 'react'
import { useState } from 'react'
import { formatWhole, timeAgo } from '../../../lib'
import type { ApiState } from '../account-model'
import { useApiKeys } from '../use-api-keys'
import { buttonStyle, iconButtonStyle } from './parts'

const rowStyle = 'flex min-h-14 items-center gap-4 px-4 py-2'
const areaNames: Record<ApiUsageContract['area'], string> = { replays: 'Replays today' }

function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState('Copy')

  async function copy() {
    await navigator.clipboard.writeText(text).then(
      () => setLabel('Copied'),
      () => setLabel('Copy by hand'),
    )
  }

  return (
    <button type="button" onClick={() => void copy()} className={buttonStyle}>
      <span aria-live="polite">{label}</span>
    </button>
  )
}

type KeyRowProps = { apiKey: AccountApiKeyContract; secret: string | null; isBusy: boolean; onDelete: () => void }

function KeyRow({ apiKey, secret, isBusy, onDelete }: KeyRowProps) {
  const [isAsking, setIsAsking] = useState(false)

  if (secret) {
    return (
      <div className={`${rowStyle} flex-wrap bg-white/[0.03]`}>
        <div className="min-w-0 flex-1 basis-72">
          <div className="font-medium text-strong">{apiKey.name}</div>
          <code className="mt-0.5 block font-mono text-sm break-all text-text select-all">{secret}</code>
        </div>
        <span className="text-sm text-soft">Shown once</span>
        <CopyButton text={secret} />
      </div>
    )
  }

  return (
    <div className={rowStyle}>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-strong">{apiKey.name}</div>
        <div className="font-mono text-[0.8125rem] text-soft">{apiKey.prefix}…</div>
      </div>
      {isAsking ? (
        <>
          <button
            type="button"
            onClick={() => setIsAsking(false)}
            className="text-sm font-semibold text-soft hover:text-strong"
          >
            Cancel
          </button>
          <button type="button" disabled={isBusy} onClick={onDelete} className={`${buttonStyle} text-red-400!`}>
            Delete key
          </button>
        </>
      ) : (
        <>
          <span className="text-sm text-soft">{apiKey.lastUsedAt ? timeAgo(apiKey.lastUsedAt) : 'Never used'}</span>
          <button
            type="button"
            aria-label={`Delete ${apiKey.name}`}
            onClick={() => setIsAsking(true)}
            className={`-mr-1.5 ${iconButtonStyle}`}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  )
}

function NewKeyRow({
  isBusy,
  onCreate,
  onClose,
}: {
  isBusy: boolean
  onCreate: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')

  function submit(event: SubmitEvent) {
    event.preventDefault()

    if (name.trim()) {
      onCreate(name.trim())
    }
  }

  return (
    <form onSubmit={submit} className={rowStyle}>
      <input
        ref={(input) => input?.focus()}
        value={name}
        maxLength={40}
        aria-label="Name of the key"
        placeholder="Name"
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
        className="h-9 min-w-0 flex-1 bg-transparent font-medium text-strong outline-none placeholder:text-soft/60"
      />
      <button type="button" onClick={onClose} className="text-sm font-semibold text-soft hover:text-strong">
        Cancel
      </button>
      <button type="submit" disabled={isBusy || !name.trim()} className={buttonStyle}>
        Create
      </button>
    </form>
  )
}

function UsageRow({ usage }: { usage: ApiUsageContract }) {
  return (
    <div className="flex h-12 items-center gap-4 px-4 text-sm">
      <span className="flex-1 text-soft">{areaNames[usage.area]}</span>
      <span className="h-1.5 w-28 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <span
          className="block h-full rounded-full bg-text"
          style={{ width: `${Math.min(100, (100 * usage.usedToday) / usage.dailyLimit)}%` }}
        />
      </span>
      <span className="numeric text-soft">
        <span className="font-semibold text-strong">{formatWhole(usage.usedToday)}</span> /{' '}
        {formatWhole(usage.dailyLimit)}
      </span>
    </div>
  )
}

type Frame = (parts: { action: ReactNode; rows: ReactNode }) => ReactNode

function LoadedKeys({ loadedApi, frame }: { loadedApi: AccountApiContract; frame: Frame }) {
  const { api, secret, isBusy, hasFailed, create, remove } = useApiKeys(loadedApi)
  const [isNaming, setIsNaming] = useState(false)
  const newestId = api.keys.at(-1)?.id

  const action = (
    <div className="flex items-center gap-4">
      <a
        href="https://api.brawltome.app/docs"
        className="text-sm font-semibold text-soft transition-colors hover:text-strong"
      >
        Docs
      </a>
      {api.keys.length < MAX_API_KEYS && (
        <button type="button" disabled={isNaming} onClick={() => setIsNaming(true)} className={buttonStyle}>
          New key
        </button>
      )}
    </div>
  )

  const rows = (
    <>
      {hasFailed && (
        <p role="alert" className="px-4 py-3 text-sm font-medium text-red-400">
          That didn't work, try again
        </p>
      )}
      {isNaming && (
        <NewKeyRow
          isBusy={isBusy}
          onClose={() => setIsNaming(false)}
          onCreate={(name) => void create(name).then((isMade) => isMade && setIsNaming(false))}
        />
      )}
      {api.keys.map((apiKey) => (
        <KeyRow
          key={apiKey.id}
          apiKey={apiKey}
          secret={apiKey.id === newestId ? secret : null}
          isBusy={isBusy}
          onDelete={() => void remove(apiKey.id)}
        />
      ))}
      {api.keys.length === 0 && !isNaming && <div className={`${rowStyle} text-soft`}>No keys</div>}
      {api.keys.length > 0 && api.usage.map((usage) => <UsageRow key={usage.area} usage={usage} />)}
    </>
  )

  return frame({ action, rows })
}

export function Keys({ state, frame }: { state: ApiState; frame: Frame }) {
  if (state.status === 'failed') {
    return frame({ action: null, rows: <div className={`${rowStyle} text-soft`}>Couldn't load your keys</div> })
  }

  return <LoadedKeys loadedApi={state.api} frame={frame} />
}
