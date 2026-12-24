import type { ArchitecturePolicy, ArchitectureRepository } from '../src/types'

export const policy: ArchitecturePolicy = {
  roles: {
    '@fixture/api': 'application',
    '@fixture/site': 'application',
    '@fixture/players': 'capability',
    '@fixture/rankings': 'capability',
    '@fixture/contracts': 'contracts',
    '@fixture/game-data': 'foundation',
    '@fixture/replay-art': 'browser',
    '@fixture/api-client': 'published',
    '@fixture/replay-viewer': 'published',
    '@fixture/database-migrations': 'tooling',
  },
  moduleSchemas: {
    players: '@fixture/players',
    rankings: '@fixture/rankings',
    queue: '@fixture/refresh-operations',
  },
  allowedExports: {
    '@fixture/api': ['.'],
    '@fixture/site': [],
    '@fixture/players': ['.'],
    '@fixture/rankings': ['.'],
    '@fixture/contracts': ['.'],
    '@fixture/game-data': ['.', './migrations', './testing'],
    '@fixture/replay-art': ['.'],
    '@fixture/api-client': ['.'],
    '@fixture/replay-viewer': ['.'],
    '@fixture/database-migrations': [],
  },
  testOnlyExports: {
    '@fixture/game-data': ['./testing'],
  },
  toolingOnlyExports: {
    '@fixture/game-data': ['./migrations'],
  },
  capabilityDependencies: {
    '@fixture/players': [],
    '@fixture/rankings': ['@fixture/players'],
  },
  contractsDependencies: ['@fixture/game-data'],
  pureDomainModules: ['@fixture/players'],
  databasePackages: ['database-client'],
  localImportAliases: {
    '@fixture/site': ['@/'],
  },
  workspaceRoleDependencies: {},
  workspacePackageDependencies: {},
  deployedMigrations: [],
  exceptions: [],
}

const base: ArchitectureRepository = {
  workspaces: [
    {
      name: '@fixture/api',
      path: 'apps/api',
      dependencies: ['@fixture/players'],
      exports: ['.'],
      sourceFiles: [{ path: 'apps/api/src/index.ts', imports: ['@fixture/players'], source: '' }],
    },
    {
      name: '@fixture/site',
      path: 'apps/site',
      dependencies: ['@fixture/contracts'],
      exports: [],
      sourceFiles: [{ path: 'apps/site/src/index.ts', imports: ['@fixture/contracts'], source: '' }],
    },
    {
      name: '@fixture/players',
      path: 'packages/players',
      dependencies: ['@fixture/game-data'],
      exports: ['.'],
      sourceFiles: [{ path: 'packages/players/src/index.ts', imports: ['@fixture/game-data'], source: '' }],
    },
    {
      name: '@fixture/rankings',
      path: 'packages/rankings',
      dependencies: ['@fixture/players'],
      exports: ['.'],
      sourceFiles: [{ path: 'packages/rankings/src/index.ts', imports: ['@fixture/players'], source: '' }],
    },
    {
      name: '@fixture/contracts',
      path: 'packages/contracts',
      dependencies: ['@fixture/game-data'],
      exports: ['.'],
      sourceFiles: [{ path: 'packages/contracts/src/index.ts', imports: ['@fixture/game-data'], source: '' }],
    },
    {
      name: '@fixture/game-data',
      path: 'packages/game-data',
      dependencies: [],
      exports: ['.'],
      sourceFiles: [{ path: 'packages/game-data/src/index.ts', imports: [], source: '' }],
    },
    {
      name: '@fixture/replay-art',
      path: 'packages/replay-art',
      dependencies: [],
      exports: ['.'],
      sourceFiles: [{ path: 'packages/replay-art/src/index.ts', imports: [], source: '' }],
    },
    {
      name: '@fixture/api-client',
      path: 'packages/api-client',
      dependencies: [],
      exports: ['.'],
      sourceFiles: [{ path: 'packages/api-client/src/index.ts', imports: [], source: '' }],
    },
    {
      name: '@fixture/replay-viewer',
      path: 'packages/replay-viewer',
      dependencies: [],
      exports: ['.'],
      sourceFiles: [{ path: 'packages/replay-viewer/src/index.ts', imports: [], source: '' }],
    },
    {
      name: '@fixture/database-migrations',
      path: 'tooling/database-migrations',
      dependencies: [],
      exports: [],
      sourceFiles: [{ path: 'tooling/database-migrations/src/cli.ts', imports: [], source: '' }],
    },
  ],
}

export const validFixture = structuredClone(base)

export function withImport(
  importer: string,
  specifier: string,
  options: { dependency?: string; file?: string } = {},
): ArchitectureRepository {
  const fixture = structuredClone(base)
  const workspace = fixture.workspaces.find(({ name }) => name === importer)

  if (!workspace) {
    throw new Error(`Unknown fixture workspace: ${importer}`)
  }

  workspace.sourceFiles.push({
    path: options.file ?? `${workspace.path}/src/violation.ts`,
    imports: [specifier],
    source: '',
  })

  if (options.dependency && !workspace.dependencies.includes(options.dependency)) {
    workspace.dependencies.push(options.dependency)
  }

  return fixture
}

export function cycleFixture(): ArchitectureRepository {
  const fixture = structuredClone(base)
  const players = fixture.workspaces.find(({ name }) => name === '@fixture/players')

  if (!players) {
    throw new Error('Missing Players fixture')
  }

  players.dependencies.push('@fixture/rankings')
  players.sourceFiles.push({ path: 'packages/players/src/cycle.ts', imports: ['@fixture/rankings'], source: '' })

  return fixture
}
