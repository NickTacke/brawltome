import { describe, expect, test } from 'bun:test'
import { discordInviteUrl } from '../domain/discord-invite'

describe('discordInviteUrl', () => {
  test.each([
    ['horns', 'https://discord.gg/horns'],
    ['/Yx8x47yUw', 'https://discord.gg/Yx8x47yUw'],
    ['nZ8quGt ', 'https://discord.gg/nZ8quGt'],
    ['a/../b', null],
    ['', null],
    [null, null],
  ])('makes %p into %p', (code, url) => {
    expect(discordInviteUrl(code)).toBe(url)
  })
})
