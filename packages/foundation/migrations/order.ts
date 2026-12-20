import type { Migration } from '../migration'
import { deployedOrder } from './deployed-order'

const deployedIdentities = new Set(deployedOrder)

export function isDeployed(identity: string): boolean {
  return deployedIdentities.has(identity)
}

// ties are broken by identity so the order never depends on how the modules list their migrations
export function orderMigrations(unresolvedMigrations: readonly Migration[]): Migration[] {
  const migrations = resolveOptionalRequirements(unresolvedMigrations)

  validateDependencies(migrations)

  const deployed = orderDeployed(migrations)
  const placed = new Set(deployed.map(({ identity }) => identity))
  const undeployed = migrations.filter(({ identity }) => !isDeployed(identity))

  return [...deployed, ...orderByDependencies(undeployed, placed)]
}

export function checkDeployedMigrationsPresent(migrations: readonly Migration[]): void {
  const identities = new Set(migrations.map(({ identity }) => identity))

  for (const identity of deployedOrder) {
    if (!identities.has(identity)) {
      throw new Error(`deployed migration ${identity} is missing from the modules`)
    }
  }
}

export function dependenciesOf(migration: Migration): string[] {
  const requirements = migration.requires ?? []

  return migration.predecessor ? [migration.predecessor, ...requirements] : [...requirements]
}

function resolveOptionalRequirements(migrations: readonly Migration[]): Migration[] {
  const identities = new Set(migrations.map(({ identity }) => identity))

  return migrations.map((migration) => {
    if (!migration.requiresIfPresent) {
      return migration
    }

    const present = migration.requiresIfPresent.filter((identity) => identities.has(identity))

    return { ...migration, requires: [...(migration.requires ?? []), ...present] }
  })
}

function validateDependencies(migrations: readonly Migration[]): void {
  const identities = new Set<string>()

  for (const { identity } of migrations) {
    if (identities.has(identity)) {
      throw new Error(`duplicate migration identity ${identity}`)
    }

    identities.add(identity)
  }

  for (const migration of migrations) {
    if (migration.predecessor && !identities.has(migration.predecessor)) {
      throw new Error(`missing predecessor ${migration.predecessor} for ${migration.identity}`)
    }

    const unknownRequirement = migration.requires?.find((identity) => !identities.has(identity))

    if (unknownRequirement) {
      throw new Error(`unknown requirement ${unknownRequirement} for ${migration.identity}`)
    }
  }
}

function orderDeployed(migrations: readonly Migration[]): Migration[] {
  const byIdentity = new Map(migrations.map((migration) => [migration.identity, migration]))
  const present = deployedOrder.flatMap((identity) => byIdentity.get(identity) ?? [])
  const placed = new Set<string>()

  for (const migration of present) {
    const laterDependency = dependenciesOf(migration).find((identity) => !placed.has(identity))

    if (laterDependency) {
      throw new Error(
        `deployed migration ${migration.identity} cannot depend on ${laterDependency}, which does not come before it in the deployed order`,
      )
    }

    placed.add(migration.identity)
  }

  return present
}

// Kahn's algorithm, always taking the alphabetically first ready migration
function orderByDependencies(migrations: readonly Migration[], placed: ReadonlySet<string>): Migration[] {
  const remaining = new Map(migrations.map((migration) => [migration.identity, migration]))
  const done = new Set(placed)
  const ordered: Migration[] = []

  while (remaining.size > 0) {
    const ready = readyMigrations(remaining, done)

    if (ready.length === 0) {
      throw new Error(`migrations depend on each other in a cycle: ${findCycle(remaining).join(' -> ')}`)
    }

    const next = ready[0]

    ordered.push(next)
    done.add(next.identity)
    remaining.delete(next.identity)
  }

  return ordered
}

function readyMigrations(remaining: ReadonlyMap<string, Migration>, done: ReadonlySet<string>): Migration[] {
  const ready = [...remaining.values()].filter((migration) =>
    dependenciesOf(migration).every((identity) => done.has(identity)),
  )

  return sortByIdentity(ready)
}

// every remaining migration waits on another remaining one, so following those waits must loop
function findCycle(remaining: ReadonlyMap<string, Migration>): string[] {
  const path: string[] = []
  let current = sortByIdentity([...remaining.values()])[0]

  while (!path.includes(current.identity)) {
    path.push(current.identity)
    const waitingOn = dependenciesOf(current).flatMap((identity) => remaining.get(identity) ?? [])

    current = sortByIdentity(waitingOn)[0]
  }

  return [...path.slice(path.indexOf(current.identity)), current.identity]
}

// code unit order, as a plain sort() of the identities would give
function sortByIdentity(migrations: readonly Migration[]): Migration[] {
  return [...migrations].sort((left, right) => compareCodeUnits(left.identity, right.identity))
}

function compareCodeUnits(left: string, right: string): number {
  if (left < right) {
    return -1
  }

  if (left > right) {
    return 1
  }

  return 0
}
