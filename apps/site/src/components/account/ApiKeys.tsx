import { useRouter } from '@tanstack/react-router'
import { createAccountApiKey, deleteAccountApiKey, getAccountApi } from '../../server/account'
import { railAccount } from '../rail/use-rail-account'
import type { ApiState } from './account-model'
import { sectionTitleStyle } from './account-styles'
import { KeysSheet } from './KeysSheet'

export function ApiKeys({ state }: { state: ApiState }) {
  const router = useRouter()

  if (state.status === 'failed') {
    return (
      <section>
        <h2 className={sectionTitleStyle}>API keys</h2>
        <p className="mt-2 text-soft">Couldn't load your keys</p>
      </section>
    )
  }

  async function leave() {
    railAccount.showSignedOut()
    await router.invalidate()
  }

  const ports = {
    create: (name: string) => createAccountApiKey({ data: name }),
    remove: (id: string) => deleteAccountApiKey({ data: id }),
    read: () => getAccountApi(),
    leave,
  }

  return (
    <section>
      <KeysSheet loadedApi={state.api} ports={ports} />
    </section>
  )
}
