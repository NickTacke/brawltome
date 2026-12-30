import { expect, test } from 'bun:test'
import { desktopLinkViewSchema, signedInPcsSchema, signOutPcInputSchema } from '../src'

const found = {
  status: 'waiting',
  userCode: 'ABCD-2345',
  deviceName: 'ADA-PC',
  expiresAt: '2026-12-30T10:10:00.000Z',
}

test('a link names the pc and its code, and an expired one names nothing', () => {
  expect(desktopLinkViewSchema.parse(found)).toEqual(found as ReturnType<typeof desktopLinkViewSchema.parse>)
  expect(desktopLinkViewSchema.parse({ status: 'expired' })).toEqual({ status: 'expired' })
  expect(desktopLinkViewSchema.safeParse({ ...found, status: 'expired' }).success).toBe(false)
  expect(desktopLinkViewSchema.safeParse({ status: 'waiting' }).success).toBe(false)
})

test('a signed-in pc is named by an id, never by its token', () => {
  const pc = {
    tokenId: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295',
    deviceName: 'ADA-PC',
    createdAt: '2026-12-30T10:00:00.000Z',
    lastUsedAt: '2026-12-30T11:00:00.000Z',
  }

  expect(signedInPcsSchema.parse([pc])).toEqual([pc])
  expect(signedInPcsSchema.safeParse([{ ...pc, token: 'secret' }]).success).toBe(false)
  expect(signOutPcInputSchema.safeParse({ tokenId: 'x'.repeat(43) }).success).toBe(false)
})
