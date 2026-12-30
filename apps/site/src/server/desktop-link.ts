import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import { approveLinkForVisitor, denyLinkForVisitor } from './desktop-link-writes'
import { loadDesktopLink } from './load-desktop-link'
import { currentSession } from './session-cookie'
import { signOutPcForVisitor } from './signed-in-pcs'
import { currentWriteRequest } from './write-request'

const codeSchema = z.string().max(64)

export const getDesktopLink = createServerFn({ method: 'GET' })
  .validator(codeSchema.nullable())
  .handler(({ data: code }) => {
    setResponseHeader('cache-control', 'private, no-store')

    return loadDesktopLink(code, currentSession())
  })

export const approveDesktopLink = createServerFn({ method: 'POST' })
  .validator(z.object({ code: codeSchema, accountId: z.uuid() }))
  .handler(({ data }) => approveLinkForVisitor(data, currentWriteRequest()))

export const denyDesktopLink = createServerFn({ method: 'POST' })
  .validator(codeSchema)
  .handler(({ data: code }) => denyLinkForVisitor(code, currentWriteRequest()))

export const signOutAccountPc = createServerFn({ method: 'POST' })
  .validator(z.uuid())
  .handler(({ data: tokenId }) => signOutPcForVisitor(tokenId, currentWriteRequest()))
