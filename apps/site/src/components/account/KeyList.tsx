import type { AccountApiContract } from '@brawltome/contracts'
import { ApiKeyRow } from './ApiKeyRow'
import { listStyle } from './account-styles'
import { MadeKey } from './MadeKey'
import { NewKeyForm } from './NewKeyForm'
import type { KeyWrites } from './use-key-writes'

type KeyListProps = {
  keys: AccountApiContract['keys']
  writes: Pick<KeyWrites, 'made' | 'failed' | 'forgetFailure' | 'remove'>
  isNaming: boolean
  onCreate: (name: string) => void
  onStopNaming: () => void
  onCloseSecret: () => void
}

export function KeyList({ keys, writes, isNaming, onCreate, onStopNaming, onCloseSecret }: KeyListProps) {
  const { made, failed, forgetFailure, remove } = writes
  const failedId = failed?.kind === 'delete' ? failed.id : null

  function cancelDelete(id: string) {
    if (id === failedId) {
      forgetFailure()
    }
  }

  return (
    <ul className={listStyle}>
      {keys.map((apiKey) =>
        apiKey.id === made?.id ? (
          <MadeKey key={apiKey.id} name={apiKey.name} secret={made.secret} onDone={onCloseSecret} />
        ) : (
          <ApiKeyRow
            key={apiKey.id}
            apiKey={apiKey}
            hasFailed={apiKey.id === failedId}
            onDelete={() => void remove(apiKey.id)}
            onCancel={() => cancelDelete(apiKey.id)}
          />
        ),
      )}
      {isNaming && <NewKeyForm hasFailed={failed?.kind === 'create'} onCreate={onCreate} onClose={onStopNaming} />}
    </ul>
  )
}
