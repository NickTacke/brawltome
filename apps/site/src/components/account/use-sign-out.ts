import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { signOutAccount } from '../../server/account'
import { leaveAccount } from './leave-account'

export function useSignOut() {
  const router = useRouter()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)

  async function signOut() {
    setIsSigningOut(true)
    setHasFailed(false)

    const answer = await signOutAccount().catch(() => ({ kind: 'failed' }) as const)

    setIsSigningOut(false)

    if (answer.kind === 'failed') {
      setHasFailed(true)

      return
    }

    await leaveAccount(router)
  }

  return { signOut, isSigningOut, hasFailed }
}
