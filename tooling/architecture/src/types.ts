export type WorkspaceRole =
  | 'application'
  | 'capability'
  | 'foundation'
  | 'contracts'
  | 'adapter'
  | 'browser'
  | 'published'
  | 'tooling'

export type ArchitectureRule =
  | 'app-to-app'
  | 'capability-allow-list'
  | 'cross-module-sql'
  | 'cross-package-relative-import'
  | 'cycle'
  | 'deep-import'
  | 'domain-import'
  | 'missing-workspace-role'
  | 'package-export'
  | 'role-dependency'
  | 'test-only-import'
  | 'tooling-only-import'
  | 'undeclared-dependency'
  | 'unresolved-alias'

export interface SourceFile {
  path: string
  imports: string[]
  // file text, read for rules that look at content rather than imports
  source: string
}

export interface Workspace {
  name: string
  path: string
  dependencies: string[]
  exports: string[]
  sourceFiles: SourceFile[]
}

export interface ArchitectureRepository {
  workspaces: Workspace[]
}

export interface TemporaryArchitectureException {
  id: string
  rule: ArchitectureRule
  importer: string
  dependency?: string
  files: [string, ...string[]]
  importPath?: string
  reason: string
  issue: string
  expiresWhen: string
}

export interface ArchitecturePolicy {
  roles: Record<string, WorkspaceRole>
  // sql schema name -> the module package that owns it
  moduleSchemas: Record<string, string>
  allowedExports: Record<string, string[]>
  // exports that only files under a tests directory or named *.test.* may import
  testOnlyExports: Record<string, string[]>
  // exports that only tooling workspaces and test files may import
  toolingOnlyExports: Record<string, string[]>
  capabilityDependencies: Record<string, string[]>
  contractsDependencies: string[]
  // modules whose domain/ imports neither the folders around it nor a database package
  pureDomainModules: string[]
  // packages that hand out a database client or build queries
  databasePackages: string[]
  localImportAliases: Record<string, string[]>
  workspaceRoleDependencies: Record<string, WorkspaceRole[]>
  // single packages a workspace may use outside the roles it may depend on
  workspacePackageDependencies: Record<string, string[]>
  // migration identities production has applied; their sql can't change, so the cross-module sql rule skips them
  deployedMigrations: readonly string[]
  exceptions: TemporaryArchitectureException[]
}

export interface ArchitectureViolation {
  rule: ArchitectureRule
  importer: string
  dependency?: string
  file?: string
  importPath?: string
  message: string
}

export interface ArchitectureResult {
  violations: ArchitectureViolation[]
  appliedExceptions: TemporaryArchitectureException[]
  staleExceptions: TemporaryArchitectureException[]
}
