import { builtinModules } from 'node:module'
import { dirname, normalize, resolve } from 'node:path'
import { readMigrationDeclaration } from './migration-declarations'
import { findSchemaReferences } from './sql-references'
import type {
  ArchitecturePolicy,
  ArchitectureRepository,
  ArchitectureResult,
  ArchitectureViolation,
  SourceFile,
  TemporaryArchitectureException,
  Workspace,
  WorkspaceRole,
} from './types'

const nodeBuiltins = new Set(
  builtinModules.flatMap((name) => {
    const bareName = name.replace(/^node:/, '')

    return [bareName, `node:${bareName}`]
  }),
)

const allowedRoleDependencies: Record<WorkspaceRole, WorkspaceRole[]> = {
  application: ['adapter', 'browser', 'capability', 'contracts', 'foundation'],
  capability: ['capability', 'contracts', 'foundation'],
  foundation: ['foundation'],
  contracts: ['foundation'],
  adapter: ['capability', 'contracts', 'foundation'],
  // code that runs in a page, so it can't lean on server packages
  browser: ['published'],
  // published to npm and installed outside the repo, where only the other published packages exist
  published: ['published'],
  tooling: ['adapter', 'capability', 'contracts', 'foundation'],
}

export function checkArchitecture(repository: ArchitectureRepository, policy: ArchitecturePolicy): ArchitectureResult {
  const workspaceByName = new Map(repository.workspaces.map((workspace) => [workspace.name, workspace]))

  const violations = [
    ...repository.workspaces
      .filter((workspace) => !policy.roles[workspace.name])
      .map(
        (workspace): ArchitectureViolation => ({
          rule: 'missing-workspace-role',
          importer: workspace.name,
          message: `${workspace.name} does not have an assigned workspace role`,
        }),
      ),
    ...checkExports(repository.workspaces, policy),
    ...checkDeclaredDependencies(repository.workspaces, workspaceByName, policy),
    ...checkImports(repository.workspaces, workspaceByName, policy),
    ...checkCycles(repository.workspaces, workspaceByName),
    ...checkCrossModuleSql(repository.workspaces, policy),
    ...checkDomainImports(repository.workspaces, policy),
  ]

  const matchedFiles = new Map<TemporaryArchitectureException, Set<string>>()

  const unexcepted = violations.filter((violation) => {
    const exception = policy.exceptions.find((candidate) => matchesException(candidate, violation))

    if (!exception || !violation.file) {
      return true
    }

    const files = matchedFiles.get(exception) ?? new Set<string>()

    files.add(violation.file)
    matchedFiles.set(exception, files)

    return false
  })

  const appliedExceptions = [...matchedFiles.keys()]

  return {
    violations: unexcepted,
    appliedExceptions,
    staleExceptions: policy.exceptions.filter((exception) => {
      const files = matchedFiles.get(exception)

      return (
        !Array.isArray(exception.files) ||
        exception.files.length === 0 ||
        !files ||
        exception.files.some((file) => !files.has(file))
      )
    }),
  }
}

function checkExports(workspaces: Workspace[], policy: ArchitecturePolicy): ArchitectureViolation[] {
  return workspaces.flatMap((workspace) =>
    workspace.exports
      .filter((exportPath) => !policy.allowedExports[workspace.name]?.includes(exportPath))
      .map((exportPath) => ({
        rule: 'package-export' as const,
        importer: workspace.name,
        file: `${workspace.path}/package.json`,
        importPath: exportPath,
        message: `${workspace.name} exposes unapproved package export ${exportPath}`,
      })),
  )
}

function checkDeclaredDependencies(
  workspaces: Workspace[],
  workspaceByName: Map<string, Workspace>,
  policy: ArchitecturePolicy,
): ArchitectureViolation[] {
  return workspaces.flatMap((importer) =>
    importer.dependencies.flatMap((dependencyName) => {
      const dependency = workspaceByName.get(dependencyName)

      if (!dependency) {
        return []
      }

      const violation = checkDependencyRule(importer, dependency, policy, {
        importer: importer.name,
        dependency: dependency.name,
        file: `${importer.path}/package.json`,
        importPath: dependency.name,
      })

      return violation ? [violation] : []
    }),
  )
}

function checkImports(
  workspaces: Workspace[],
  workspaceByName: Map<string, Workspace>,
  policy: ArchitecturePolicy,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = []

  for (const importer of workspaces) {
    if (!policy.roles[importer.name]) {
      continue
    }

    for (const sourceFile of importer.sourceFiles) {
      for (const importPath of sourceFile.imports) {
        if (importPath.startsWith('.')) {
          const target = findRelativeTarget(importer, sourceFile.path, importPath, workspaces)

          if (target && target.name !== importer.name) {
            violations.push({
              rule: 'cross-package-relative-import',
              importer: importer.name,
              dependency: target.name,
              file: sourceFile.path,
              importPath,
              message: `${importer.name} crosses into ${target.name} through a relative import`,
            })
          }

          continue
        }

        if (isAlias(importPath)) {
          const allowedAliases = policy.localImportAliases[importer.name] ?? []

          if (!isConfinedLocalAlias(importPath, importer, allowedAliases)) {
            violations.push({
              rule: 'unresolved-alias',
              importer: importer.name,
              file: sourceFile.path,
              importPath,
              message: `${importer.name} uses unresolved or escaping import alias ${importPath}`,
            })
          }

          continue
        }

        const dependencyName = workspaceNameFromSpecifier(importPath, workspaceByName)

        if (!dependencyName) {
          const externalDependency = externalDependencyName(importPath)

          if (externalDependency && !importer.dependencies.includes(externalDependency)) {
            violations.push({
              rule: 'undeclared-dependency',
              importer: importer.name,
              dependency: externalDependency,
              file: sourceFile.path,
              importPath,
              message: `${importer.name} imports undeclared dependency ${externalDependency}`,
            })
          }

          continue
        }

        const dependency = workspaceByName.get(dependencyName)

        if (!dependency) {
          continue
        }

        const common = {
          importer: importer.name,
          dependency: dependency.name,
          file: sourceFile.path,
          importPath,
        }

        if (isListedExport(importPath, dependency, policy.testOnlyExports) && !isTestFile(sourceFile.path)) {
          violations.push({
            rule: 'test-only-import',
            ...common,
            message: `${importPath} is for tests only, but ${sourceFile.path} is not a test file`,
          })
        }

        const isToolingOrTest = policy.roles[importer.name] === 'tooling' || isTestFile(sourceFile.path)

        if (isListedExport(importPath, dependency, policy.toolingOnlyExports) && !isToolingOrTest) {
          violations.push({
            rule: 'tooling-only-import',
            ...common,
            message: `${importPath} is for tooling and tests only, but ${sourceFile.path} is neither`,
          })
        }

        if (dependency.name === importer.name) {
          if (!isExported(importPath, dependency)) {
            violations.push({
              rule: 'deep-import',
              ...common,
              message: `${importPath} is not exported by ${dependency.name}`,
            })
          }

          continue
        }

        if (!importer.dependencies.includes(dependency.name)) {
          violations.push({
            rule: 'undeclared-dependency',
            ...common,
            message: `${importer.name} imports undeclared workspace dependency ${dependency.name}`,
          })
        }

        if (!isExported(importPath, dependency)) {
          violations.push({
            rule: 'deep-import',
            ...common,
            message: `${importPath} is not exported by ${dependency.name}`,
          })
        }

        const dependencyViolation = checkDependencyRule(importer, dependency, policy, common)

        if (dependencyViolation) {
          violations.push(dependencyViolation)
        }
      }
    }
  }

  return violations
}

function checkCrossModuleSql(workspaces: Workspace[], policy: ArchitecturePolicy): ArchitectureViolation[] {
  const schemas = Object.keys(policy.moduleSchemas)
  const ownerByMigration = migrationOwners(workspaces, policy)
  const violations: ArchitectureViolation[] = []

  for (const workspace of workspaces) {
    const foreignSchemas = schemas.filter((schema) => policy.moduleSchemas[schema] !== workspace.name)
    const ownsNoSchema = foreignSchemas.length === schemas.length

    if (ownsNoSchema) {
      continue
    }

    for (const sourceFile of workspace.sourceFiles) {
      if (isTestFile(sourceFile.path)) {
        continue
      }

      const fileViolations = isMigrationFile(sourceFile.path, workspace)
        ? [
            ...checkMigrationSql(workspace, sourceFile, foreignSchemas, policy, ownerByMigration),
            ...checkMigrationChains(workspace, sourceFile, policy),
          ]
        : checkFileSql(workspace, sourceFile, foreignSchemas, policy)

      violations.push(...fileViolations)
    }
  }

  return violations
}

function checkFileSql(
  workspace: Workspace,
  sourceFile: SourceFile,
  foreignSchemas: string[],
  policy: ArchitecturePolicy,
): ArchitectureViolation[] {
  const linesBySchema = findLinesBySchema(sourceFile, foreignSchemas)

  return [...linesBySchema].map(([schema, lines]) => ({
    rule: 'cross-module-sql' as const,
    importer: workspace.name,
    dependency: policy.moduleSchemas[schema],
    file: sourceFile.path,
    importPath: schema,
    message: `${workspace.name} reads the ${schema} schema of ${policy.moduleSchemas[schema]} (lines ${lines.join(', ')})`,
  }))
}

// a deployed migration's sql can't change, so only new ones are checked; a new migration may reference
// another module's schema once its requires makes that module's migration run first
function checkMigrationSql(
  workspace: Workspace,
  sourceFile: SourceFile,
  foreignSchemas: string[],
  policy: ArchitecturePolicy,
  ownerByMigration: Map<string, string>,
): ArchitectureViolation[] {
  const { identity, requires } = readMigrationDeclaration(sourceFile.source)

  if (identity !== undefined && policy.deployedMigrations.includes(identity)) {
    return []
  }

  const requiredOwners = new Set(requires.map((required) => ownerByMigration.get(required)))
  const migrationName = identity ?? sourceFile.path
  const linesBySchema = findLinesBySchema(sourceFile, foreignSchemas)
  const unrequiredSchemas = [...linesBySchema].filter(([schema]) => !requiredOwners.has(policy.moduleSchemas[schema]))

  return unrequiredSchemas.map(([schema, lines]) => {
    const owner = policy.moduleSchemas[schema]

    return {
      rule: 'cross-module-sql' as const,
      importer: workspace.name,
      dependency: owner,
      file: sourceFile.path,
      importPath: schema,
      message: `${workspace.name} migration ${migrationName} reads the ${schema} schema of ${owner} (lines ${lines.join(', ')}), but its requires names no ${owner} migration`,
    }
  })
}

// a module that took in another one has a chain of migrations per schema, and only requires orders one chain
// against the other
function checkMigrationChains(
  workspace: Workspace,
  sourceFile: SourceFile,
  policy: ArchitecturePolicy,
): ArchitectureViolation[] {
  const { identity, requires } = readMigrationDeclaration(sourceFile.source)

  const ownSchemas = Object.keys(policy.moduleSchemas).filter(
    (schema) => policy.moduleSchemas[schema] === workspace.name,
  )

  if (identity === undefined || ownSchemas.length < 2 || policy.deployedMigrations.includes(identity)) {
    return []
  }

  const orderedSchemas = new Set([identity, ...requires].map(schemaOfMigration))
  const linesBySchema = findLinesBySchema(sourceFile, ownSchemas)
  const unorderedSchemas = [...linesBySchema].filter(([schema]) => !orderedSchemas.has(schema))

  return unorderedSchemas.map(([schema, lines]) => ({
    rule: 'cross-module-sql' as const,
    importer: workspace.name,
    dependency: workspace.name,
    file: sourceFile.path,
    importPath: schema,
    message: `${workspace.name} migration ${identity} reads its ${schema} schema (lines ${lines.join(', ')}), but its requires names no migration of that schema`,
  }))
}

// an identity starts with its schema's name, with hyphens instead of underscores
function schemaOfMigration(identity: string): string {
  return identity.split('/')[0].replaceAll('-', '_')
}

function findLinesBySchema(sourceFile: SourceFile, foreignSchemas: string[]): Map<string, number[]> {
  const linesBySchema = new Map<string, number[]>()

  for (const { schema, line } of findSchemaReferences(sourceFile.source, foreignSchemas)) {
    const lines = linesBySchema.get(schema) ?? []

    if (!lines.includes(line)) {
      lines.push(line)
    }

    linesBySchema.set(schema, lines)
  }

  return linesBySchema
}

// migration identity -> the module package whose migrations folder declares it
function migrationOwners(workspaces: Workspace[], policy: ArchitecturePolicy): Map<string, string> {
  const modulePackages = new Set(Object.values(policy.moduleSchemas))
  const ownerByMigration = new Map<string, string>()

  for (const workspace of workspaces) {
    if (!modulePackages.has(workspace.name)) {
      continue
    }

    for (const sourceFile of workspace.sourceFiles) {
      if (!isMigrationFile(sourceFile.path, workspace)) {
        continue
      }

      const { identity } = readMigrationDeclaration(sourceFile.source)

      if (identity !== undefined) {
        ownerByMigration.set(identity, workspace.name)
      }
    }
  }

  return ownerByMigration
}

function checkDomainImports(workspaces: Workspace[], policy: ArchitecturePolicy): ArchitectureViolation[] {
  const modules = workspaces.filter((workspace) => policy.pureDomainModules.includes(workspace.name))

  return modules.flatMap((workspace) => {
    const domainFiles = workspace.sourceFiles.filter(({ path }) => path.startsWith(`${workspace.path}/domain/`))

    return domainFiles.flatMap((sourceFile) =>
      sourceFile.imports
        .filter(
          (importPath) => leavesDomain(workspace, sourceFile.path, importPath) || isDatabaseImport(importPath, policy),
        )
        .map((importPath) => ({
          rule: 'domain-import' as const,
          importer: workspace.name,
          file: sourceFile.path,
          importPath,
          message: `${workspace.name} imports ${importPath} into domain/, which only holds types and rules`,
        })),
    )
  })
}

// everything else in a module builds on its domain/, so domain/ can't import it back
function leavesDomain(workspace: Workspace, sourcePath: string, importPath: string): boolean {
  if (importPath === workspace.name) {
    return true
  }

  const target = normalize(`${dirname(sourcePath)}/${importPath}`)

  return importPath.startsWith('.') && !target.startsWith(`${workspace.path}/domain/`)
}

function isDatabaseImport(importPath: string, policy: ArchitecturePolicy): boolean {
  return policy.databasePackages.some((name) => importPath === name || importPath.startsWith(`${name}/`))
}

function checkDependencyRule(
  importer: Workspace,
  dependency: Workspace,
  policy: ArchitecturePolicy,
  location: Pick<ArchitectureViolation, 'importer' | 'dependency' | 'file' | 'importPath'>,
): ArchitectureViolation | undefined {
  const importerRole = policy.roles[importer.name]
  const dependencyRole = policy.roles[dependency.name]

  if (!importerRole || !dependencyRole || importer.name === dependency.name) {
    return undefined
  }

  if (importerRole === 'application' && dependencyRole === 'application') {
    return {
      rule: 'app-to-app',
      ...location,
      message: `${importer.name} imports application source from ${dependency.name}`,
    }
  }

  const allowedRoles = policy.workspaceRoleDependencies[importer.name] ?? allowedRoleDependencies[importerRole]
  const isAllowedPackage = policy.workspacePackageDependencies[importer.name]?.includes(dependency.name) ?? false
  const roleIsForbidden = !allowedRoles.includes(dependencyRole) && !isAllowedPackage

  const contractDependencyIsForbidden =
    importerRole === 'contracts' && !policy.contractsDependencies.includes(dependency.name)

  if (roleIsForbidden || contractDependencyIsForbidden) {
    return {
      rule: 'role-dependency',
      ...location,
      message: `${importerRole} ${importer.name} cannot depend on ${dependencyRole} ${dependency.name}`,
    }
  }

  if (
    importerRole === 'capability' &&
    dependencyRole === 'capability' &&
    !policy.capabilityDependencies[importer.name]?.includes(dependency.name)
  ) {
    return {
      rule: 'capability-allow-list',
      ...location,
      message: `${importer.name} is not allowed to depend on capability ${dependency.name}`,
    }
  }

  return undefined
}

function checkCycles(workspaces: Workspace[], workspaceByName: Map<string, Workspace>): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = []
  const visited = new Set<string>()
  const active = new Set<string>()
  const stack: string[] = []
  const reported = new Set<string>()

  function visit(workspace: Workspace) {
    if (active.has(workspace.name)) {
      const cycleStart = stack.indexOf(workspace.name)
      const cycle = [...stack.slice(cycleStart), workspace.name]
      const key = [...new Set(cycle)].sort().join('|')

      if (!reported.has(key)) {
        reported.add(key)

        violations.push({
          rule: 'cycle',
          importer: workspace.name,
          dependency: stack.at(-1),
          message: `Workspace dependency cycle: ${cycle.join(' -> ')}`,
        })
      }

      return
    }

    if (visited.has(workspace.name)) {
      return
    }

    active.add(workspace.name)
    stack.push(workspace.name)
    for (const dependencyName of workspace.dependencies) {
      const dependency = workspaceByName.get(dependencyName)

      if (dependency) {
        visit(dependency)
      }
    }

    stack.pop()
    active.delete(workspace.name)
    visited.add(workspace.name)
  }

  for (const workspace of workspaces) {
    visit(workspace)
  }

  return violations
}

function isAlias(specifier: string): boolean {
  return specifier.startsWith('@/') || specifier.startsWith('#') || specifier.startsWith('/')
}

function isConfinedLocalAlias(specifier: string, importer: Workspace, prefixes: string[]): boolean {
  const prefix = prefixes.find((candidate) => specifier.startsWith(candidate))

  if (!prefix) {
    return false
  }

  const workspaceRoot = normalize(resolve('/', importer.path))
  const target = normalize(resolve(workspaceRoot, specifier.slice(prefix.length)))

  return target === workspaceRoot || target.startsWith(`${workspaceRoot}/`)
}

function externalDependencyName(specifier: string): string | undefined {
  if (specifier.startsWith('bun:') || nodeBuiltins.has(specifier) || nodeBuiltins.has(specifier.split('/')[0])) {
    return undefined
  }

  if (specifier.startsWith('@')) {
    const [scope, name] = specifier.split('/')

    return name ? `${scope}/${name}` : undefined
  }

  return specifier.split('/')[0] || undefined
}

function workspaceNameFromSpecifier(specifier: string, workspaceByName: Map<string, Workspace>): string | undefined {
  return [...workspaceByName.keys()]
    .sort((left, right) => right.length - left.length)
    .find((name) => specifier === name || specifier.startsWith(`${name}/`))
}

function isExported(specifier: string, dependency: Workspace): boolean {
  if (specifier === dependency.name) {
    return dependency.exports.includes('.')
  }

  const subpath = `.${specifier.slice(dependency.name.length)}`

  return dependency.exports.some((exportPath) => {
    if (exportPath === subpath) {
      return true
    }

    if (!exportPath.includes('*')) {
      return false
    }

    const [prefix, suffix] = exportPath.split('*')

    return subpath.startsWith(prefix) && subpath.endsWith(suffix)
  })
}

function isListedExport(specifier: string, dependency: Workspace, listedExports: Record<string, string[]>): boolean {
  const subpath = specifier === dependency.name ? '.' : `.${specifier.slice(dependency.name.length)}`

  return listedExports[dependency.name]?.includes(subpath) ?? false
}

function isTestFile(path: string): boolean {
  const segments = path.split('/')
  const fileName = segments.at(-1) ?? ''

  return segments.includes('tests') || fileName.includes('.test.')
}

function isMigrationFile(path: string, workspace: Workspace): boolean {
  return path.startsWith(`${workspace.path}/migrations/`)
}

function findRelativeTarget(
  importer: Workspace,
  sourcePath: string,
  specifier: string,
  workspaces: Workspace[],
): Workspace | undefined {
  const absoluteTarget = normalize(resolve('/', dirname(sourcePath), specifier))

  return workspaces.find((candidate) => {
    if (candidate.name === importer.name) {
      return false
    }

    const workspaceRoot = normalize(resolve('/', candidate.path))

    return absoluteTarget === workspaceRoot || absoluteTarget.startsWith(`${workspaceRoot}/`)
  })
}

function matchesException(exception: TemporaryArchitectureException, violation: ArchitectureViolation): boolean {
  return (
    exception.rule === violation.rule &&
    exception.importer === violation.importer &&
    optionalMatch(exception.dependency, violation.dependency) &&
    Array.isArray(exception.files) &&
    exception.files.length > 0 &&
    violation.file !== undefined &&
    exception.files.includes(violation.file) &&
    optionalMatch(exception.importPath, violation.importPath)
  )
}

function optionalMatch(expected: string | undefined, actual: string | undefined): boolean {
  return expected === undefined || expected === actual
}
