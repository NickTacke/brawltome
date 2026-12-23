import type { AccountApiContract } from '@brawltome/contracts'
import { ApiKeyRow } from './ApiKeyRow'
import { listStyle } from './account-styles'
import { MadeKey } from './MadeKey'
import { NewKeyForm } from './NewKeyForm'
import type { KeyWrites } from './use-key-writes'

type KeyListProps = {
  keys: AccountApiContract['keys']
  writes: Pick<KeyWrites, 'secret' | 'failed' | 'forgetFailure' | 'remove'>
  isNaming: boolean
  onCreate: (name: string) => void
  onStopNaming: () => void
  onCloseSecret: () => void
}

export function KeyList({ keys, writes, isNaming, onCreate, onStopNaming, onCloseSecret }: KeyListProps) {
  const { secret, failed, forgetFailure, remove } = writes
  // the api lists the newest key last
  const madeId = secret === null ? undefined : keys.at(-1)?.id

  return (
    <ul className={listStyle}>
      {keys.map((apiKey) =>
        apiKey.id === madeId && secret !== null ? (
          <MadeKey key={apiKey.id} name={apiKey.name} secret={secret} onDone={onCloseSecret} />
        ) : (
          <ApiKeyRow
            key={apiKey.id}
            apiKey={apiKey}
            hasFailed={failed?.kind === 'delete' && failed.id === apiKey.id}
            onDelete={() => void remove(apiKey.id)}
            onCancel={forgetFailure}
          />
        ),
      )}
      {isNaming && <NewKeyForm hasFailed={failed?.kind === 'create'} onCreate={onCreate} onClose={onStopNaming} />}
    </ul>
  )
}
