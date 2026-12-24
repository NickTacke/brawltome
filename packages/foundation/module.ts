import type { ContractRouter, Meta, Router } from '@orpc/server'
import type { Migration } from './migration'
import type { ModuleRuntime } from './module-runtime'
import type { RequestContext } from './procedures'

export type ModuleRouter = Router<ContractRouter<Meta>, RequestContext>

// a section of the public API reference: the procedures tagged with its name, under this title and text. a module with
// internal procedures too tags those differently, so they stay out
export type PublicApiSection = {
  name: string
  title: string
  description: string
}

// routes gets the shared runtime, plus a part of the module's own when it needs more. the default, never, takes every
// module, so a list that never calls routes names no runtime
export type BrawltomeModule<TRuntime extends ModuleRuntime = never> = {
  name: string
  dependsOn: readonly string[]
  migrations: readonly Migration[]
  // owners of modules this one took over: their migrations have run under that prefix, so they keep it
  formerOwners?: readonly string[]
  // runs once at startup; the API serves the procedures it returns under the module's name
  routes?: (runtime: TRuntime) => ModuleRouter
  publicApi?: PublicApiSection
}

export function checkModuleList(modules: readonly BrawltomeModule[]): void {
  const loadedNames = new Set<string>()

  for (const module of modules) {
    if (loadedNames.has(module.name)) {
      throw new Error(`module ${module.name} is listed twice`)
    }

    loadedNames.add(module.name)
  }

  for (const module of modules) {
    const missingName = module.dependsOn.find((name) => !loadedNames.has(name))

    if (missingName) {
      throw new Error(`module ${module.name} depends on ${missingName}, which is not loaded`)
    }
  }

  checkNoCycle(modules)
  checkMigrationOwners(modules)
}

// the migration plan chains predecessors per owner prefix, so no two modules can add to the same one
function checkMigrationOwners(modules: readonly BrawltomeModule[]): void {
  const moduleNameByOwner = new Map<string, string>()

  for (const module of modules) {
    for (const owner of listMigrationOwners(module)) {
      const otherModuleName = moduleNameByOwner.get(owner)

      if (otherModuleName !== undefined) {
        throw new Error(`modules ${otherModuleName} and ${module.name} both own migrations under ${owner}`)
      }

      moduleNameByOwner.set(owner, module.name)
    }
  }
}

// one prefix of the module's own, and those it says it took over
function listMigrationOwners({ name, migrations, formerOwners = [] }: BrawltomeModule): string[] {
  const owners = [...new Set(migrations.map(({ identity }) => identity.split('/')[0]))]
  const currentOwners = owners.filter((owner) => !formerOwners.includes(owner))

  if (currentOwners.length > 1) {
    throw new Error(`module ${name} has migrations under more than one owner: ${currentOwners.join(', ')}`)
  }

  return owners
}

function checkNoCycle(modules: readonly BrawltomeModule[]): void {
  const dependenciesByName = new Map(modules.map((module) => [module.name, module.dependsOn]))
  const acyclicNames = new Set<string>()

  for (const module of modules) {
    const cycle = findCycle(module.name, [], dependenciesByName, acyclicNames)

    if (cycle) {
      throw new Error(`modules depend on each other in a cycle: ${cycle.join(' -> ')}`)
    }
  }
}

function findCycle(
  name: string,
  path: readonly string[],
  dependenciesByName: ReadonlyMap<string, readonly string[]>,
  acyclicNames: Set<string>,
): string[] | null {
  if (path.includes(name)) {
    return [...path.slice(path.indexOf(name)), name]
  }

  if (acyclicNames.has(name)) {
    return null
  }

  const pathWithName = [...path, name]

  for (const dependency of dependenciesByName.get(name) ?? []) {
    const cycle = findCycle(dependency, pathWithName, dependenciesByName, acyclicNames)

    if (cycle) {
      return cycle
    }
  }

  acyclicNames.add(name)

  return null
}

export function listPublicApiSections(modules: readonly BrawltomeModule[]): PublicApiSection[] {
  return modules.flatMap((module) => module.publicApi ?? [])
}
