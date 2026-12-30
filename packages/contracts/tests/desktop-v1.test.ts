import { describe, expect, test } from 'bun:test'
import {
  desktopLinkInputSchema,
  desktopLinkPollSchema,
  desktopLinkStartSchema,
  desktopLobbyInputSchema,
  desktopReplayQuerySchema,
  desktopReplaySchema,
  desktopSessionSchema,
  desktopVersionSchema,
  parseDesktopLobbyOutput,
} from '../src'
import { generateContractOpenApi } from '../src/openapi'

type OpenApiObject = { properties?: Record<string, unknown>; additionalProperties?: unknown; [key: string]: unknown }

const fixtureNames = ['1v1', '2v2', 'no-data']

async function readFixture(name: string) {
  return Bun.file(`${import.meta.dir}/fixtures/desktop-v1-lobby-${name}.json`).json()
}

// the standing may be wrapped in anyOf, oneOf or allOf for nullability
function findObjectSchema(schema: unknown): OpenApiObject | undefined {
  const candidate = schema as OpenApiObject | undefined

  if (!candidate) {
    return undefined
  }

  if (candidate.properties) {
    return candidate
  }

  for (const key of ['anyOf', 'oneOf', 'allOf']) {
    const members = candidate[key]

    if (!Array.isArray(members)) {
      continue
    }

    const found = members.map(findObjectSchema).find((member) => member !== undefined)

    if (found) {
      return found
    }
  }

  return undefined
}

function additionalPropertiesOf(schema: unknown): unknown {
  return findObjectSchema(schema)?.additionalProperties
}

function lobbyInput(brawlhallaIds: number[]) {
  return {
    matchType: '1v1',
    players: brawlhallaIds.map((brawlhallaId, index) => ({ brawlhallaId, team: index })),
  }
}

describe('desktop v1 lobby contract', () => {
  test('parses the shared lobby fixtures unchanged', async () => {
    for (const name of fixtureNames) {
      const fixture = await readFixture(name)

      expect(parseDesktopLobbyOutput(fixture)).toEqual(fixture)
    }
  })

  test('drops a field it does not know instead of failing', async () => {
    const fixture = await readFixture('1v1')

    expect(parseDesktopLobbyOutput({ ...fixture, addedLater: true })).toEqual(fixture)
  })

  test('refuses a lobby with no players, five players or the same player twice', () => {
    expect(desktopLobbyInputSchema.safeParse(lobbyInput([])).success).toBe(false)
    expect(desktopLobbyInputSchema.safeParse(lobbyInput([1, 2, 3, 4, 5])).success).toBe(false)
    expect(desktopLobbyInputSchema.safeParse(lobbyInput([7, 7])).success).toBe(false)

    expect(desktopLobbyInputSchema.safeParse(lobbyInput([1])).success).toBe(true)
    expect(desktopLobbyInputSchema.safeParse(lobbyInput([1, 2, 3, 4])).success).toBe(true)
  })

  test('accepts 0.2.0 and 0.2.0-beta.1 as versions and refuses v0.2.0, 0.2 and 1.2.3.4', () => {
    expect(desktopVersionSchema.safeParse('0.2.0').success).toBe(true)
    expect(desktopVersionSchema.safeParse('0.2.0-beta.1').success).toBe(true)

    for (const invalid of ['v0.2.0', '0.2', '1.2.3.4']) {
      expect(desktopVersionSchema.safeParse(invalid).success).toBe(false)
    }
  })

  test('declares the lobby route with the version header and the 426 answer', () => {
    const operation = generateContractOpenApi().paths['/desktop/v1/lobby']?.post

    expect(operation).toMatchObject({
      operationId: 'postDesktopLobby',
      parameters: [{ in: 'header', name: 'x-desktop-version', required: true }],
    })

    expect(Object.keys(operation?.responses ?? {})).toEqual(['200', '426'])
  })

  test('declares the Valhallan list with the version header and the 426 answer', () => {
    const operation = generateContractOpenApi().paths['/desktop/v1/valhallans']?.get

    expect(operation).toMatchObject({
      operationId: 'getDesktopValhallans',
      parameters: [{ in: 'header', name: 'x-desktop-version', required: true }],
    })

    expect(Object.keys(operation?.responses ?? {})).toEqual(['200', '426'])
  })

  test('leaves every desktop v1 object open, so generated clients accept new fields', () => {
    const schemas = generateContractOpenApi().components?.schemas ?? {}

    const names = [
      'DesktopLobby',
      'DesktopLobbyCard',
      'DesktopLobbyPlayer',
      'DesktopLobbyInput',
      'DesktopUpdateRequired',
      'DesktopValhallans',
      'DesktopLinkInput',
      'DesktopLinkStart',
      'DesktopLinkTokenInput',
      'DesktopLinkPoll',
      'DesktopSession',
      'DesktopReplay',
    ]

    for (const name of names) {
      expect(schemas[name]).toBeDefined()
      expect(additionalPropertiesOf(schemas[name])).toBeUndefined()
    }

    const playerProperties = (schemas.DesktopLobbyPlayer as OpenApiObject).properties
    const cardProperties = (schemas.DesktopLobbyCard as OpenApiObject).properties

    for (const standing of [playerProperties?.oneVsOne, cardProperties?.teamStanding]) {
      expect(standing).toBeDefined()
      expect(additionalPropertiesOf(standing)).toBeUndefined()
      expect(findObjectSchema(standing)?.properties).toHaveProperty('rating')
    }
  })
})

describe('desktop v1 sign-in contract', () => {
  const start = {
    deviceSecret: 'x'.repeat(43),
    userCode: 'ABCD-2345',
    approveUrl: 'https://brawltome.app/desktop/link?code=ABCD-2345',
    intervalSeconds: 3,
    expiresInSeconds: 600,
  }

  test('a started link has a code and the address of the approve page', () => {
    expect(desktopLinkStartSchema.parse(start)).toEqual(start)
    expect(desktopLinkStartSchema.safeParse({ ...start, approveUrl: '/desktop/link' }).success).toBe(false)
  })

  test('an installed app takes a code or a secret of another format', () => {
    expect(desktopLinkStartSchema.safeParse({ ...start, userCode: 'ABCDE-23456', deviceSecret: 'x' }).success).toBe(
      true,
    )
  })

  test('a poll has a token and an account only when it is approved', () => {
    const waiting = { status: 'waiting', token: null, account: null }
    const approved = { status: 'approved', token: 'x'.repeat(43), account: { name: 'Ada' } }

    expect(desktopLinkPollSchema.parse(waiting)).toEqual(waiting)
    expect(desktopLinkPollSchema.parse(approved)).toEqual(approved)
  })

  test('drops a field it does not know instead of failing', () => {
    const session = { account: { name: 'Ada' }, canUpload: true }

    expect(desktopLinkStartSchema.parse({ ...start, addedLater: true })).toEqual(start)
    expect(desktopSessionSchema.parse({ ...session, addedLater: true })).toEqual(session)
    expect(desktopLinkInputSchema.parse({ deviceName: '', addedLater: true })).toEqual({ deviceName: '' })
  })

  test('declares each route with the version header, and the token header where one is needed', () => {
    const { paths } = generateContractOpenApi()

    const headersOf = (operation: unknown) =>
      ((operation as { parameters?: Array<{ name: string }> })?.parameters ?? []).map(({ name }) => name)

    const linkRoutes = [paths['/desktop/v1/link']?.post, paths['/desktop/v1/link/token']?.post]

    const tokenRoutes = [
      paths['/desktop/v1/session']?.get,
      paths['/desktop/v1/session/sign-out']?.post,
      paths['/desktop/v1/replays']?.post,
      paths['/desktop/v1/replays/{uploadId}']?.get,
    ]

    expect(linkRoutes.map((route) => route?.operationId)).toEqual(['postDesktopLink', 'postDesktopLinkToken'])

    expect(tokenRoutes.map((route) => route?.operationId)).toEqual([
      'getDesktopSession',
      'postDesktopSessionSignOut',
      'postDesktopReplay',
      'getDesktopReplay',
    ])

    expect(linkRoutes.map(headersOf)).toEqual([['x-desktop-version'], ['x-desktop-version']])

    for (const route of tokenRoutes) {
      expect(headersOf(route)).toEqual(expect.arrayContaining(['x-desktop-version', 'authorization']))
    }
  })
})

describe('desktop v1 replay contract', () => {
  test('a file is sent with its name, and with its time when the pc knows it', () => {
    const query = { fileName: '[11.00] Fangwild.replay' }

    expect(desktopReplayQuerySchema.parse(query)).toEqual(query)

    expect(desktopReplayQuerySchema.parse({ ...query, lastModifiedMs: '1798650000000' })).toEqual({
      ...query,
      lastModifiedMs: 1_798_650_000_000,
    })
  })

  test('refuses a file without a usable name and a time that is no number', () => {
    const refused = [
      {},
      { fileName: '' },
      { fileName: 'x'.repeat(256) },
      { fileName: 'a\0.replay' },
      { fileName: 'a.replay', lastModifiedMs: 'yesterday' },
    ]

    for (const query of refused) {
      expect(desktopReplayQuerySchema.safeParse(query).success).toBe(false)
    }
  })

  test('an installed app takes a status and a refusal it does not know', () => {
    const answer = {
      uploadId: null,
      status: 'added-later',
      matchId: null,
      rejection: 'added-later',
      canSendAgain: true,
    }

    expect(desktopReplaySchema.parse({ ...answer, addedLater: true })).toEqual(answer)
  })
})
