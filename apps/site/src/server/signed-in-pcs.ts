import '@tanstack/react-start/server-only'
import { signedInPcsSchema, signedOutPcSchema } from '@brawltome/contracts'
import type { PcSignOutAnswer, SignedInPcs } from '../components/account/account-model'
import type { AccountWriteRequest } from './account-writes'
import { writeForVisitor } from './account-writes'
import { readApi, writeApi } from './api'
import { optionalRead, readOptional } from './optional-read'
import { sessionHeaders } from './session-headers'

export function readSignedInPcs(sessionToken: string): Promise<SignedInPcs> {
  const options = { ...optionalRead, ...sessionHeaders(sessionToken) }

  const readPcs = async (): Promise<SignedInPcs> => {
    const pcs = await readApi('/account/desktop-tokens', signedInPcsSchema, 'load signed-in pcs', options)

    return { status: 'loaded', pcs }
  }

  return readOptional(readPcs, { status: 'failed' })
}

// also when it was signed out before: either way the pc is off the list
export function signOutPcForVisitor(tokenId: string, request: AccountWriteRequest): Promise<PcSignOutAnswer> {
  const description = `sign out pc ${tokenId}`

  return writeForVisitor({ request, description, failureEvent: 'site.account.pc_sign_out_failed' }, async (options) => {
    await writeApi('POST', '/account/desktop-tokens/sign-out', { tokenId }, signedOutPcSchema, description, options)

    return { kind: 'removed' }
  })
}
