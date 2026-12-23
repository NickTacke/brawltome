import { describe, expect, test } from 'bun:test'
import { accountsModule } from '@brawltome/accounts'
import { clanModule } from '@brawltome/clan'
import type { BrawltomeModule, Database, ModuleRuntime } from '@brawltome/foundation'
import { checkModuleList } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import { queueModule } from '@brawltome/queue'
import { replayApiModule } from '@brawltome/replay-api'
import { replaysModule } from '@brawltome/replays'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import type { ApiRuntime } from '../src/modules'
import { apiModules } from '../src/modules'
import { createOrpcRoutes } from '../src/orpc/mount'
import type { OrpcRouter } from '../src/orpc/router'
import { createOrpcRouter } from '../src/orpc/router'
import type { VisitorRefreshDependencies } from '../src/orpc/visitor-refresh'
import { createVisitorRefreshProcedures } from '../src/orpc/visitor-refresh'
import type { VisitorViewDependencies } from '../src/orpc/visitor-views'
import { createVisitorViewProcedures } from '../src/orpc/visitor-views'
import { workerModules } from '../src/worker-modules'

function without<TModule extends BrawltomeModule>(modules: readonly TModule[], left: BrawltomeModule): TModule[] {
  return modules.filter((module) => module !== left)
}

// building the procedures only hands the database to them; nothing here calls a handler that would read it
const runtime: ApiRuntime = {
  database: {} as Database,
  logger: silentLogger,
  discovery: { metrics: null },
  player: { readBoardPlaces: async () => new Map(), searchPlayers: async () => [] },
  replays: { files: null, art: null, operatorAccountIds: [], isOpen: false },
  apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
}

// the same goes for the api's own procedures and what they are handed
const refresh = createVisitorRefreshProcedures({} as VisitorRefreshDependencies)
const views = createVisitorViewProcedures({} as VisitorViewDependencies)

describe('module lists', () => {
  test('the API loads every module its modules depend on', () => {
    expect(() => checkModuleList(apiModules)).not.toThrow()
  })

  test('the operations worker loads every module its modules depend on', () => {
    expect(() => checkModuleList(workerModules)).not.toThrow()
  })

  test('leaving out a module nothing depends on still passes', () => {
    expect(() => checkModuleList(without(apiModules, replayApiModule))).not.toThrow()
  })

  test('leaving out a module others depend on names a dependant', () => {
    expect(() => checkModuleList(without(apiModules, queueModule))).toThrow(
      'module accounts depends on queue, which is not loaded',
    )

    expect(() => checkModuleList(without(apiModules, accountsModule))).toThrow(
      'module replays depends on accounts, which is not loaded',
    )

    expect(() => checkModuleList(without(apiModules, replaysModule))).toThrow(
      'module replay-api depends on replays, which is not loaded',
    )
  })
})

describe('oRPC router built from a module list', () => {
  test('puts the procedures of each module under its name', () => {
    const router = createOrpcRouter(apiModules, runtime, {})

    expect(Object.keys(router).sort()).toEqual([
      'accounts',
      'api-keys',
      'clan',
      'discovery',
      'esports',
      'player',
      'ranking',
      'replay-api',
      'replays',
      'statistics',
      'status',
    ])

    expect(Object.keys(router.accounts)).toEqual([
      'current',
      'pinnedPlayers',
      'primaryPlayer',
      'pinPlayer',
      'unpinPlayer',
      'reorderPinnedPlayers',
      'signOut',
      'themes',
      'saveTheme',
      'deleteTheme',
      'selectTheme',
    ])

    expect(Object.keys(router['api-keys'])).toEqual(['account', 'createKey', 'deleteKey'])

    expect(Object.keys(router.clan).sort()).toEqual([
      'board',
      'byId',
      'findOnBoard',
      'membershipByPlayerId',
      'rankedList',
      'standingById',
    ])

    expect(Object.keys(router.discovery)).toEqual(['search'])
    expect(Object.keys(router.esports)).toEqual(['byPlayerId'])

    expect(Object.keys(router.replays)).toEqual([
      'access',
      'upload',
      'match',
      'playerMatches',
      'recentMatches',
      'myMatches',
      'replayFile',
      'playback',
      'timeline',
      'mine',
      'myOlderMatches',
    ])

    expect(Object.keys(router['replay-api'])).toEqual(['submit', 'parse', 'setVisibility', 'data', 'timeline', 'art'])

    expect(Object.keys(router.player)).toEqual([
      'byId',
      'byIds',
      'search',
      'history',
      'rankedSummaries',
      'referenceById',
      'careerById',
      'seasonStarts',
      'mostPlayedLegends',
      'metaLegends',
      'rankedLadders',
    ])

    expect(Object.keys(router.ranking)).toEqual([
      'rankedById',
      'boardRanksById',
      'leaderboardPage',
      'leaderboardFind',
      'recentActivityPage',
      'recentActivityMovers',
      'dayClimbers',
      'busiestHours',
    ])

    expect(Object.keys(router.statistics)).toEqual(['legendPicks'])
  })

  test("puts the api's own procedures beside the modules", () => {
    const moduleKeys = Object.keys(createOrpcRouter(apiModules, runtime, {}))
    const router = createOrpcRouter(apiModules, runtime, { refresh, views })

    expect(Object.keys(router).sort()).toEqual([...moduleKeys, 'refresh', 'views'].sort())
    expect(Object.keys(router.refresh)).toEqual(['player', 'clan'])
    expect(Object.keys(router.views)).toEqual(['player'])
  })

  test("refuses a module named like one of the api's own groups", () => {
    const refreshModule = { name: 'refresh', dependsOn: [], migrations: [] } satisfies BrawltomeModule

    expect(() => createOrpcRouter([...apiModules, refreshModule], runtime, { refresh })).toThrow(
      "module refresh has the name of one of the api's own procedure groups",
    )
  })

  test('types the router with exactly the served keys', () => {
    const servedKeys: Array<keyof OrpcRouter> = ['status', 'refresh', 'views', 'accounts', 'clan', 'player']

    // @ts-expect-error a module name that widened to string would let any key through
    const unservedKey: keyof OrpcRouter = 'nothing'

    expect(servedKeys).not.toContain(unservedKey)
  })

  test('needs the runtime part each listed module asks for', () => {
    const sharedRuntime: ModuleRuntime = { database: {} as Database, logger: silentLogger }

    // @ts-expect-error replay-api's procedures need runtime.apiKeys
    createOrpcRouter(apiModules, { ...sharedRuntime, discovery: runtime.discovery, replays: runtime.replays }, {})

    // @ts-expect-error replays' procedures need runtime.replays
    expect(() => createOrpcRouter([replaysModule], sharedRuntime, {})).toThrow()

    const router = createOrpcRouter([clanModule], sharedRuntime, {})

    expect(Object.keys(router).sort()).toEqual(['clan', 'status'])
  })

  test('has no clan key without the clan module, and still answers /v1/status', async () => {
    const router = createOrpcRouter(without(apiModules, clanModule), runtime, {})
    const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })
    const app = new Hono()

    app.route('/', createOrpcRoutes({ telemetry, internalSecret: undefined, router }))

    const response = await app.fetch(new Request('http://api.test/v1/status'))

    expect(router).not.toHaveProperty('clan')

    expect(Object.keys(router).sort()).toEqual([
      'accounts',
      'api-keys',
      'discovery',
      'esports',
      'player',
      'ranking',
      'replay-api',
      'replays',
      'statistics',
      'status',
    ])

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ready' })
  })
})
