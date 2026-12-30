import { createPostgresAccounts, requireAccount } from '@brawltome/accounts'
import type { DesktopLinkViewContract, SignedInPcContract } from '@brawltome/contracts'
import {
  approveDesktopLinkInputSchema,
  approvedDesktopLinkSchema,
  deniedDesktopLinkSchema,
  desktopLinkCodeInputSchema,
  desktopLinkViewSchema,
  signedInPcsSchema,
  signedOutPcSchema,
  signOutPcInputSchema,
} from '@brawltome/contracts'
import type { ModuleRuntime } from '@brawltome/foundation'
import { internalProcedure } from '@brawltome/foundation'
import { approveLink, denyLink, readLink } from '../db/links'
import { listSignedInPcs, signOutToken } from '../db/tokens'
import type { LinkView } from '../domain/links'
import type { SignedInPc } from '../domain/tokens'
import { formatUserCode, parseUserCode } from '../domain/user-codes'

const tags = ['accounts']

function toLinkContract(link: LinkView): DesktopLinkViewContract {
  if (link.status === 'expired' || link.status === 'takenByAnother') {
    return { status: link.status }
  }

  const { status, userCode, deviceName, expiresAt } = link

  return { status, userCode: formatUserCode(userCode), deviceName, expiresAt: expiresAt.toISOString() }
}

function toPcContract({ tokenId, deviceName, createdAt, lastUsedAt }: SignedInPc): SignedInPcContract {
  return { tokenId, deviceName, createdAt: createdAt.toISOString(), lastUsedAt: lastUsedAt.toISOString() }
}

// what the site calls for its approve page and the account page, always with the visitor's session
export function createDesktopSignInProcedures({ database }: ModuleRuntime) {
  const { accounts } = createPostgresAccounts(database)
  const { sql } = database

  const link = internalProcedure
    .route({
      method: 'GET',
      path: '/account/desktop-link',
      operationId: 'desktopSignIn.link',
      summary: 'A sign-in of the Windows app',
      tags,
    })
    .input(desktopLinkCodeInputSchema)
    .output(desktopLinkViewSchema)
    .handler(async ({ context, input }) => {
      const { id: accountId } = await requireAccount(accounts, context.visitorSessionToken)
      const userCode = parseUserCode(input.code)

      return toLinkContract(userCode ? await readLink(sql, { userCode, accountId }) : { status: 'expired' })
    })

  const approve = internalProcedure
    .route({
      method: 'POST',
      path: '/account/desktop-link/approve',
      operationId: 'desktopSignIn.approve',
      summary: 'Sign the Windows app in',
      tags,
    })
    .input(approveDesktopLinkInputSchema)
    .output(approvedDesktopLinkSchema)
    .handler(async ({ context, input }) => {
      const { id: accountId } = await requireAccount(accounts, context.visitorSessionToken)
      const userCode = parseUserCode(input.code)

      if (input.accountId !== accountId) {
        return { outcome: 'otherAccount' }
      }

      return { outcome: userCode ? await approveLink(sql, { userCode, accountId }) : 'expired' }
    })

  const deny = internalProcedure
    .route({
      method: 'POST',
      path: '/account/desktop-link/deny',
      operationId: 'desktopSignIn.deny',
      summary: 'Refuse a sign-in of the Windows app',
      tags,
    })
    .input(desktopLinkCodeInputSchema)
    .output(deniedDesktopLinkSchema)
    .handler(async ({ context, input }) => {
      const { id: accountId } = await requireAccount(accounts, context.visitorSessionToken)
      const userCode = parseUserCode(input.code)

      return { outcome: userCode ? await denyLink(sql, { userCode, accountId }) : 'expired' }
    })

  const pcs = internalProcedure
    .route({
      method: 'GET',
      path: '/account/desktop-tokens',
      operationId: 'desktopSignIn.pcs',
      summary: 'PCs signed in with the Windows app',
      tags,
    })
    .output(signedInPcsSchema)
    .handler(async ({ context }) => {
      const { id } = await requireAccount(accounts, context.visitorSessionToken)
      const signedInPcs = await listSignedInPcs(sql, id)

      return signedInPcs.map(toPcContract)
    })

  const signOutPc = internalProcedure
    .route({
      method: 'POST',
      path: '/account/desktop-tokens/sign-out',
      operationId: 'desktopSignIn.signOutPc',
      summary: 'Sign a PC out',
      tags,
    })
    .input(signOutPcInputSchema)
    .output(signedOutPcSchema)
    .handler(async ({ context, input }) => {
      const { id: accountId } = await requireAccount(accounts, context.visitorSessionToken)

      return { isSignedOut: await signOutToken(sql, { tokenId: input.tokenId, accountId }) }
    })

  return { link, approve, deny, pcs, signOutPc }
}
