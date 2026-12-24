import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { checkArchitecture } from '../src/check-architecture'
import { currentArchitecturePolicy } from '../src/current-policy'
import { readArchitectureRepository } from '../src/read-repository'
import { cycleFixture, policy, validFixture, withImport } from './fixtures'

function rulesFor(repository: Parameters<typeof checkArchitecture>[0]) {
  return checkArchitecture(repository, policy).violations.map(({ rule }) => rule)
}

function withSql(source: string, path = 'packages/players/src/query.ts') {
  const fixture = structuredClone(validFixture)
  const players = fixture.workspaces.find(({ name }) => name === '@fixture/players')

  players?.sourceFiles.push({ path, imports: [], source })

  return fixture
}

describe('dependency architecture', () => {
  it('contains policy only for real workspaces', () => {
    expect(currentArchitecturePolicy.roles).not.toHaveProperty('@brawltome/identity')
    expect(currentArchitecturePolicy.allowedExports).not.toHaveProperty('@brawltome/identity')
    expect(currentArchitecturePolicy.capabilityDependencies).not.toHaveProperty('@brawltome/identity')
  })

  it('accepts dependencies allowed by workspace roles and capability allow-lists', () => {
    expect(checkArchitecture(validFixture, policy).violations).toEqual([])
  })

  it("rejects sql on another module's schema", () => {
    expect(rulesFor(withSql('sql`SELECT id FROM rankings.boards`'))).toContain('cross-module-sql')
  })

  it('accepts sql on every schema of a module that owns two', () => {
    const fixture = withSql('sql`SELECT id FROM players.profiles JOIN profiles.names USING (id)`')
    const moduleSchemas = { ...policy.moduleSchemas, profiles: '@fixture/players' }

    expect(checkArchitecture(fixture, { ...policy, moduleSchemas }).violations).toEqual([])
  })

  it("needs a migration on a module's other schema to require one of its migrations", () => {
    const moduleSchemas = { ...policy.moduleSchemas, player_names: '@fixture/players' }

    const rulesOfMigration = (requires: string) => {
      const source = `const migration = { identity: 'players/0002', requires: [${requires}], sql: 'DROP TABLE player_names.old' }`
      const fixture = withSql(source, 'packages/players/migrations/0002.ts')

      return checkArchitecture(fixture, { ...policy, moduleSchemas }).violations.map(({ rule }) => rule)
    }

    expect(rulesOfMigration('')).toEqual(['cross-module-sql'])
    expect(rulesOfMigration("'player-names/0001'")).toEqual([])
  })

  it('rejects app-to-app imports', () => {
    const fixture = withImport('@fixture/site', '@fixture/api', { dependency: '@fixture/api' })

    expect(rulesFor(fixture)).toContain('app-to-app')
  })

  it('rejects package subpaths that are not exported', () => {
    const fixture = withImport('@fixture/site', '@fixture/contracts/internal', { dependency: '@fixture/contracts' })

    expect(rulesFor(fixture)).toContain('deep-import')
  })

  it('rejects relative imports that cross workspace boundaries', () => {
    const fixture = withImport('@fixture/site', '../../../packages/contracts/src/index.ts')

    expect(rulesFor(fixture)).toContain('cross-package-relative-import')
  })

  it('rejects workspace dependency cycles', () => {
    expect(rulesFor(cycleFixture())).toContain('cycle')
  })

  it('rejects imports from undeclared workspace dependencies', () => {
    const fixture = withImport('@fixture/site', '@fixture/players')

    expect(rulesFor(fixture)).toContain('undeclared-dependency')
  })

  it('rejects imports from undeclared third-party dependencies', () => {
    const fixture = withImport('@fixture/site', 'left-pad')

    expect(rulesFor(fixture)).toContain('undeclared-dependency')
  })

  it('rejects capability dependencies missing from the capability allow-list', () => {
    const fixture = withImport('@fixture/players', '@fixture/rankings', { dependency: '@fixture/rankings' })

    expect(rulesFor(fixture)).toContain('capability-allow-list')
  })

  it('rejects workspaces without an assigned role', () => {
    const fixture = structuredClone(validFixture)

    fixture.workspaces.push({
      name: '@fixture/unknown',
      path: 'packages/unknown',
      dependencies: [],
      exports: ['.'],
      sourceFiles: [],
    })

    expect(rulesFor(fixture)).toContain('missing-workspace-role')
  })

  it('allows capabilities to serve their procedures with the shared contract schemas', () => {
    const fixture = withImport('@fixture/players', '@fixture/contracts', { dependency: '@fixture/contracts' })

    expect(checkArchitecture(fixture, policy).violations).toEqual([])
  })

  it('allows contracts to depend only on configured foundation packages', () => {
    const fixture = withImport('@fixture/contracts', '@fixture/players', { dependency: '@fixture/players' })

    expect(rulesFor(fixture)).toContain('role-dependency')
  })

  it('lets applications draw with browser packages', () => {
    const fixture = withImport('@fixture/site', '@fixture/replay-art', { dependency: '@fixture/replay-art' })

    expect(checkArchitecture(fixture, policy).violations).toEqual([])
  })

  it('lets browser packages use published packages', () => {
    const fixture = withImport('@fixture/replay-art', '@fixture/api-client', { dependency: '@fixture/api-client' })

    expect(checkArchitecture(fixture, policy).violations).toEqual([])
  })

  it('keeps browser packages from depending on other workspaces', () => {
    const fixture = withImport('@fixture/replay-art', '@fixture/game-data', { dependency: '@fixture/game-data' })

    expect(rulesFor(fixture)).toContain('role-dependency')
  })

  it('lets published packages use other published packages', () => {
    const fixture = withImport('@fixture/replay-viewer', '@fixture/api-client', { dependency: '@fixture/api-client' })

    expect(checkArchitecture(fixture, policy).violations).toEqual([])
  })

  it('keeps published packages from depending on other workspaces', () => {
    const fixture = withImport('@fixture/api-client', '@fixture/contracts', { dependency: '@fixture/contracts' })

    expect(rulesFor(fixture)).toContain('role-dependency')
  })

  it('rejects unapproved package exports', () => {
    const fixture = structuredClone(validFixture)
    const players = fixture.workspaces.find(({ name }) => name === '@fixture/players')

    if (!players) {
      throw new Error('Missing Players fixture')
    }

    players.exports.push('./internal/*')

    expect(rulesFor(fixture)).toContain('package-export')
  })

  it('allows test-only exports in test files and rejects them elsewhere', () => {
    const fixture = structuredClone(validFixture)
    const gameData = fixture.workspaces.find(({ name }) => name === '@fixture/game-data')

    if (!gameData) {
      throw new Error('Missing Game Data fixture')
    }

    gameData.exports.push('./testing')
    const players = fixture.workspaces.find(({ name }) => name === '@fixture/players')

    if (!players) {
      throw new Error('Missing Players fixture')
    }

    players.sourceFiles.push({
      path: 'packages/players/tests/store.test.ts',
      imports: ['@fixture/game-data/testing'],
      source: '',
    })

    const sourceImport = structuredClone(fixture)

    sourceImport.workspaces
      .find(({ name }) => name === '@fixture/players')
      ?.sourceFiles.push({ path: 'packages/players/src/store.ts', imports: ['@fixture/game-data/testing'], source: '' })

    expect(rulesFor(fixture)).toEqual([])

    expect(checkArchitecture(sourceImport, policy).violations).toEqual([
      expect.objectContaining({ rule: 'test-only-import', file: 'packages/players/src/store.ts' }),
    ])
  })

  it('applies the test-only rule to imports inside the same package', () => {
    const sourceImport = withImport('@fixture/game-data', '@fixture/game-data/testing')

    const testImport = withImport('@fixture/game-data', '@fixture/game-data/testing', {
      file: 'packages/game-data/tests/seed.test.ts',
    })

    for (const fixture of [sourceImport, testImport]) {
      fixture.workspaces.find(({ name }) => name === '@fixture/game-data')?.exports.push('./testing')
    }

    expect(checkArchitecture(sourceImport, policy).violations).toEqual([
      expect.objectContaining({ rule: 'test-only-import', file: 'packages/game-data/src/violation.ts' }),
    ])

    expect(rulesFor(testImport)).toEqual([])
  })

  it('applies the tooling-only rule to imports inside the same package', () => {
    const sourceImport = withImport('@fixture/game-data', '@fixture/game-data/migrations')

    const testImport = withImport('@fixture/game-data', '@fixture/game-data/migrations', {
      file: 'packages/game-data/tests/migrate.test.ts',
    })

    for (const fixture of [sourceImport, testImport]) {
      fixture.workspaces.find(({ name }) => name === '@fixture/game-data')?.exports.push('./migrations')
    }

    expect(checkArchitecture(sourceImport, policy).violations).toEqual([
      expect.objectContaining({ rule: 'tooling-only-import', file: 'packages/game-data/src/violation.ts' }),
    ])

    expect(rulesFor(testImport)).toEqual([])
  })

  it('allows tooling-only exports in tooling and test files and rejects them in apps and modules', () => {
    const migrationsImport = '@fixture/game-data/migrations'
    const dependency = { dependency: '@fixture/game-data' }
    const appImport = withImport('@fixture/api', migrationsImport, dependency)
    const moduleImport = withImport('@fixture/players', migrationsImport)
    const toolingImport = withImport('@fixture/database-migrations', migrationsImport, dependency)

    const moduleTestImport = withImport('@fixture/players', migrationsImport, {
      file: 'packages/players/tests/migrate.postgres.test.ts',
    })

    const fixtures = [appImport, moduleImport, toolingImport, moduleTestImport]

    for (const fixture of fixtures) {
      fixture.workspaces.find(({ name }) => name === '@fixture/game-data')?.exports.push('./migrations')
    }

    expect(checkArchitecture(appImport, policy).violations).toEqual([
      expect.objectContaining({ rule: 'tooling-only-import', file: 'apps/api/src/violation.ts' }),
    ])

    expect(checkArchitecture(moduleImport, policy).violations).toEqual([
      expect.objectContaining({ rule: 'tooling-only-import', file: 'packages/players/src/violation.ts' }),
    ])

    expect(rulesFor(toolingImport)).toEqual([])
    expect(rulesFor(moduleTestImport)).toEqual([])
  })

  it('rejects unresolved and escaping aliases while allowing confined local aliases', () => {
    const unresolved = withImport('@fixture/site', '#players')
    const escaping = withImport('@fixture/site', '@/../../api/src/router')
    const local = withImport('@fixture/site', '@/local-module')

    expect(rulesFor(unresolved)).toContain('unresolved-alias')
    expect(rulesFor(escaping)).toContain('unresolved-alias')
    expect(rulesFor(local)).not.toContain('unresolved-alias')
  })

  it('enforces workspace-specific role restrictions for narrow tooling', () => {
    const fixture = withImport('@fixture/api', '@fixture/game-data', { dependency: '@fixture/game-data' })

    const restrictedPolicy = {
      ...policy,
      workspaceRoleDependencies: { '@fixture/api': ['capability' as const] },
    }

    expect(checkArchitecture(fixture, restrictedPolicy).violations.map(({ rule }) => rule)).toContain('role-dependency')
  })

  it('allows a single named package outside a workspace-specific role restriction', () => {
    const allowed = withImport('@fixture/site', '@fixture/game-data', { dependency: '@fixture/game-data' })
    const other = withImport('@fixture/site', '@fixture/rankings', { dependency: '@fixture/rankings' })

    const restrictedPolicy = {
      ...policy,
      workspaceRoleDependencies: { '@fixture/site': ['contracts' as const, 'browser' as const] },
      workspacePackageDependencies: { '@fixture/site': ['@fixture/game-data'] },
    }

    expect(checkArchitecture(allowed, restrictedPolicy).violations).toEqual([])
    expect(checkArchitecture(other, restrictedPolicy).violations.map(({ rule }) => rule)).toContain('role-dependency')
  })

  it('rejects forbidden declared dependencies even when source does not import them', () => {
    const fixture = structuredClone(validFixture)
    const site = fixture.workspaces.find(({ name }) => name === '@fixture/site')

    if (!site) {
      throw new Error('Missing Site fixture')
    }

    site.dependencies.push('@fixture/api')

    expect(rulesFor(fixture)).toContain('app-to-app')
  })

  it.each([
    '../api/procedures',
    '../db/tables',
    '../db/ranked/read-profile',
    '../jobs/refresh-job',
    '../planners/freshness',
    '../refresh/plan',
    '../source/client',
    '../source',
    '../index',
    '../index.js',
    '../config',
    '../migrations/0001-create-players',
    '..',
    '@fixture/players',
    'database-client',
    'database-client/core',
  ])('rejects %s in the domain folder of a module on the list', (importPath) => {
    const fixture = withImport('@fixture/players', importPath, {
      dependency: 'database-client',
      file: 'packages/players/domain/rating.ts',
    })

    expect(checkArchitecture(fixture, policy).violations).toEqual([
      expect.objectContaining({ rule: 'domain-import', file: 'packages/players/domain/rating.ts', importPath }),
    ])
  })

  it.each(['./season', './seasons/start', '@fixture/game-data'])('allows %s in a domain folder', (importPath) => {
    const fixture = withImport('@fixture/players', importPath, { file: 'packages/players/domain/rating.ts' })

    expect(checkArchitecture(fixture, policy).violations).toEqual([])
  })

  it('allows a nested domain folder to import the domain files above it', () => {
    const fixture = withImport('@fixture/players', '../rating', { file: 'packages/players/domain/seasons/start.ts' })

    expect(checkArchitecture(fixture, policy).violations).toEqual([])
  })

  it.each(['@brawltome/foundation', 'bun', 'drizzle-orm', 'postgres'])(
    'counts %s as a database package in this repository',
    (packageName) => {
      expect(currentArchitecturePolicy.databasePackages).toContain(packageName)
    },
  )

  it('leaves other folders and modules off the list out of the domain rule', () => {
    const outsideDomain = withImport('@fixture/players', '../db/tables', { file: 'packages/players/api/profile.ts' })

    const domainTest = withImport('@fixture/players', '../../source', {
      file: 'packages/players/tests/domain/a.test.ts',
    })

    const unlisted = withImport('@fixture/rankings', '../db/tables', { file: 'packages/rankings/domain/board.ts' })

    for (const fixture of [outsideDomain, domainTest, unlisted]) {
      expect(checkArchitecture(fixture, policy).violations).toEqual([])
    }
  })

  // a new module with a domain folder has to go on the list. these two import types from source/ and jobs/
  it('keeps the domain folder of every module pure, except in esports and queue', () => {
    const repository = readArchitectureRepository(resolve(import.meta.dir, '../../..'))

    const modulesWithDomain = repository.workspaces
      .filter(({ path, sourceFiles }) => sourceFiles.some((file) => file.path.startsWith(`${path}/domain/`)))
      .map(({ name }) => name)

    const unlisted = modulesWithDomain.filter((name) => !currentArchitecturePolicy.pureDomainModules.includes(name))

    expect(unlisted).toEqual(['@brawltome/esports', '@brawltome/queue'])
  })

  it('reads type-only contract imports without exposing application source', () => {
    const repository = readArchitectureRepository(resolve(import.meta.dir, '../../..'))
    const site = repository.workspaces.find(({ name }) => name === '@brawltome/site')

    expect(site?.sourceFiles.flatMap(({ imports }) => imports)).toContain('@brawltome/contracts')
    expect(repository.workspaces.find(({ name }) => name === '@brawltome/api')?.exports).toEqual(['.'])
  })

  it('enforces Clans and Players persistence ownership isolation', async () => {
    const root = resolve(import.meta.dir, '../../..')

    const readTree = async (directory: string) => {
      const files: string[] = []

      for await (const file of new Bun.Glob('**/*.ts').scan({ cwd: resolve(root, directory), absolute: true })) {
        files.push(await Bun.file(file).text())
      }

      return files.join('\n')
    }

    const clans = await readTree('packages/modules/clan')
    const players = await readTree('packages/modules/player')

    expect(clans).not.toMatch(/@brawltome\/(?:database|player)/)
    expect(players).not.toMatch(/playerClan|getPlayerGuildV1|getGuildStatsV1/)
  })

  it('keeps the dead-letter operator entry in the API app, outside the queue', () => {
    const repositoryRoot = resolve(import.meta.dir, '../../..')
    const repository = readArchitectureRepository(repositoryRoot)
    const queue = repository.workspaces.find(({ name }) => name === '@brawltome/queue')
    const api = repository.workspaces.find(({ name }) => name === '@brawltome/api')

    const readScripts = (path: string) =>
      (JSON.parse(readFileSync(resolve(repositoryRoot, path), 'utf8')) as { scripts?: Record<string, string> }).scripts

    expect(api?.sourceFiles.some(({ path }) => path.endsWith('/src/dead-letter-cli.ts'))).toBe(true)
    expect(queue?.sourceFiles.some(({ path }) => path.endsWith('/cli.ts'))).toBe(false)
    expect(queue?.exports).toEqual(['.', './testing'])
    expect(readScripts('packages/modules/queue/package.json')?.['dead-letters']).toBeUndefined()
    expect(readScripts('apps/api/package.json')?.['dead-letters']).toBe('bun src/dead-letter-cli.ts')
  })

  it('passes the current repository with no exceptions', () => {
    const repository = readArchitectureRepository(resolve(import.meta.dir, '../../..'))
    const result = checkArchitecture(repository, currentArchitecturePolicy)

    expect(result.violations).toEqual([])
    expect(result.staleExceptions).toEqual([])
    expect(result.appliedExceptions).toEqual([])
  })

  it('reports named temporary exceptions without allowing new import locations', () => {
    const fixture = withImport('@fixture/site', '@fixture/api', { dependency: '@fixture/api' })

    const resultPolicy = {
      ...policy,
      exceptions: [
        {
          id: 'v2-site-imports-api-router',
          rule: 'app-to-app' as const,
          importer: '@fixture/site',
          dependency: '@fixture/api',
          files: ['apps/site/package.json', 'apps/site/src/violation.ts'] as [string, ...string[]],
          reason: 'V2 clients still consume the API router type.',
          issue: '#186',
          expiresWhen: 'The transport contracts package owns AppRouter.',
        },
      ],
    }

    const result = checkArchitecture(fixture, resultPolicy)

    expect(result.violations).toEqual([])
    expect(result.appliedExceptions.map(({ id }) => id)).toEqual(['v2-site-imports-api-router'])

    const driftedFixture = withImport('@fixture/site', '@fixture/api', {
      dependency: '@fixture/api',
      file: 'apps/site/src/new-api-import.ts',
    })

    expect(checkArchitecture(driftedFixture, resultPolicy).violations.map(({ rule }) => rule)).toContain('app-to-app')
  })

  it('rejects unscoped exceptions and reports partially stale file scopes', () => {
    const fixture = withImport('@fixture/site', '@fixture/api', { dependency: '@fixture/api' })

    const exception = {
      id: 'v2-site-imports-api-router',
      rule: 'app-to-app' as const,
      importer: '@fixture/site',
      dependency: '@fixture/api',
      files: ['apps/site/package.json', 'apps/site/src/violation.ts', 'apps/site/src/removed.ts'] as [
        string,
        ...string[],
      ],
      reason: 'V2 clients still consume the API router type.',
      issue: '#186',
      expiresWhen: 'The transport contracts package owns AppRouter.',
    }

    const partial = checkArchitecture(fixture, { ...policy, exceptions: [exception] })

    const unscoped = checkArchitecture(fixture, {
      ...policy,
      exceptions: [{ ...exception, files: undefined } as never],
    })

    expect(partial.staleExceptions.map(({ id }) => id)).toEqual([exception.id])
    expect(unscoped.violations.map(({ rule }) => rule)).toContain('app-to-app')
  })
})
