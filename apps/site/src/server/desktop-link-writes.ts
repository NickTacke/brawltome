import '@tanstack/react-start/server-only'
import { approvedDesktopLinkSchema, deniedDesktopLinkSchema } from '@brawltome/contracts'
import type { LinkAnswer } from '../components/desktop-link/desktop-link-model'
import type { AccountWriteRequest } from './account-writes'
import { writeForVisitor } from './account-writes'
import { writeApi } from './api'

const answerFailedEvent = 'site.desktop_link.answer_failed'

type Approval = { code: string; accountId: string }

export function approveLinkForVisitor(approval: Approval, request: AccountWriteRequest): Promise<LinkAnswer> {
  const description = 'approve desktop link'

  return writeForVisitor({ request, description, failureEvent: answerFailedEvent }, async (options) => {
    const path = '/account/desktop-link/approve'
    const { outcome } = await writeApi('POST', path, approval, approvedDesktopLinkSchema, description, options)

    // the page loads again, for the account the visitor has now
    return { kind: outcome === 'otherAccount' ? 'signedOut' : outcome }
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
