import type { BrawltomeModule, ModuleRuntime } from '@brawltome/foundation'
import type { ReplayApiRuntime } from '@brawltome/replay-api'
import type { AnyContractRouter } from '@orpc/contract'
import type { Router } from '@orpc/server'
import type { apiModules } from '../modules'
import type { OrpcContext } from './context'
import type { createDiscordBotProcedures } from './discord-bot'
import type { createSiteVisitProcedures } from './site-visits'
import { status } from './status'
import type { createVisitorRefreshProcedures } from './visitor-refresh'
import type { createVisitorViewProcedures } from './visitor-views'

type ModuleWithRoutes<TRuntime extends ModuleRuntime = never> = BrawltomeModule<TRuntime> & {
  routes: NonNullable<BrawltomeModule<TRuntime>['routes']>
}

// read from the list's own type, so a client of the router sees each module's procedures with their real types
type ModuleProcedures<TModules extends readonly BrawltomeModule[]> = {
  [TModule in Extract<TModules[number], ModuleWithRoutes> as TModule['name']]: ReturnType<TModule['routes']>
}

// for work that spans modules, like a refresh asked for by a visitor
type ApiProcedures = Record<string, Router<AnyContractRouter, OrpcContext>>

export type ServedApiProcedures = {
  discord: ReturnType<typeof createDiscordBotProcedures>
  refresh: ReturnType<typeof createVisitorRefreshProcedures>
  views: ReturnType<typeof createVisitorViewProcedures>
  visits: ReturnType<typeof createSiteVisitProcedures>
}

function hasRoutes<TRuntime extends ModuleRuntime>(
  module: BrawltomeModule<TRuntime>,
): module is ModuleWithRoutes<TRuntime> {
  return module.routes !== undefined
}

// a module of the same name would silently replace the group
function checkNoNameClash(modules: readonly BrawltomeModule[], apiProcedures: ApiProcedures): void {
  const clash = modules.find((module) => module.name === 'status' || module.name in apiProcedures)

  if (clash) {
    throw new Error(`module ${clash.name} has the name of one of the api's own procedure groups`)
  }
}

// every listed module's procedures go under that module's name. the runtime has to carry the part each listed module
// asks for, so leaving one out fails the build
export function createOrpcRouter<
  TRuntime extends ModuleRuntime,
  TModules extends ReadonlyArray<BrawltomeModule<TRuntime>>,
  TApiProcedures extends ApiProcedures,
>(modules: TModules, runtime: TRuntime, apiProcedures: TApiProcedures) {
  checkNoNameClash(modules, apiProcedures)

  const moduleEntries = modules.filter(hasRoutes).map((module) => [module.name, module.routes(runtime)])
  const moduleProcedures = Object.fromEntries(moduleEntries) as ModuleProcedures<TModules>

  return { status, ...apiProcedures, ...moduleProcedures }
}

export type OrpcRouter = ReturnType<typeof createOrpcRouter<ReplayApiRuntime, typeof apiModules, ServedApiProcedures>>
