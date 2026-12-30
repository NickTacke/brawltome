import '@tanstack/react-start/server-only'
import {
  approvedDesktopLinkSchema,
  deniedDesktopLinkSchema,
  signedInPcsSchema,
  signedOutPcSchema,
} from '@brawltome/contracts'
import type { PcSignOutAnswer, SignedInPcs } from '../components/account/account-model'
import type { LinkAnswer } from '../components/desktop-link/desktop-link-model'
import type { AccountWriteRequest } from './account-writes'
import { writeForVisitor } from './account-writes'
import { readApi, writeApi } from './api'
import { optionalRead, readOptional } from './optional-read'
import { sessionHeaders } from './session-headers'

const answerFailedEvent = 'site.desktop_link.answer_failed'

export function approveLinkForVisitor(code: string, request: AccountWriteRequest): Promise<LinkAnswer> {
  const description = 'approve desktop link'

  return writeForVisitor({ request, description, failureEvent: answerFailedEvent }, async (options) => {
    const path = '/account/desktop-link/approve'
    const { outcome } = await writeApi('POST', path, { code }, approvedDesktopLinkSchema, description, options)

    return { kind: outcome === 'alreadyApproved' ? 'approved' : outcome }
  })
}

export function denyLinkForVisitor(code: string, request: AccountWriteRequest): Promise<LinkAnswer> {
  const description = 'deny desktop link'

  return writeForVisitor({ request, description, failureEvent: answerFailedEvent }, async (options) => {
    const path = '/account/desktop-link/deny'
    const { outcome } = await writeApi('POST', path, { code }, deniedDesktopLinkSchema, description, options)

    return { kind: outcome === 'alreadyApproved' ? 'approved' : outcome }
  })
}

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
