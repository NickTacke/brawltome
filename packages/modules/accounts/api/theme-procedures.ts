import {
  accountThemesSchema,
  deleteThemeInputSchema,
  saveThemeInputSchema,
  selectThemeInputSchema,
} from '@brawltome/contracts'
import { internalProcedure } from '@brawltome/foundation'
import { ORPCError } from '@orpc/server'
import type { Accounts } from '../domain/accounts'
import type { ThemesStore } from '../domain/themes'
import { TooManyThemesError, UnknownThemeError } from '../domain/themes'
import { requireAccount } from './require-account'

async function asRefusal(work: () => Promise<void>): Promise<void> {
  try {
    await work()
  } catch (error) {
    if (error instanceof TooManyThemesError) {
      throw new ORPCError('BAD_REQUEST', { message: error.message })
    }

    if (error instanceof UnknownThemeError) {
      throw new ORPCError('NOT_FOUND', { message: error.message })
    }

    throw error
  }
}

// every write answers with all themes, so the site can take over what other devices changed in between
export function createThemeProcedures(accounts: Accounts, themesStore: ThemesStore) {
  const themes = internalProcedure
    .route({
      method: 'GET',
      path: '/account/themes',
      operationId: 'accounts.themes',
      summary: 'Themes',
      tags: ['accounts'],
    })
    .output(accountThemesSchema)
    .handler(async ({ context }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      return themesStore.read(account.id)
    })

  const saveTheme = internalProcedure
    .route({
      method: 'PUT',
      path: '/account/themes/{id}',
      operationId: 'accounts.saveTheme',
      summary: 'Save a theme',
      tags: ['accounts'],
    })
    .input(saveThemeInputSchema)
    .output(accountThemesSchema)
    .handler(async ({ context, input }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      await asRefusal(() => themesStore.save(account.id, input))

      return themesStore.read(account.id)
    })

  const deleteTheme = internalProcedure
    .route({
      method: 'DELETE',
      path: '/account/themes/{id}',
      operationId: 'accounts.deleteTheme',
      summary: 'Delete a theme',
      tags: ['accounts'],
    })
    .input(deleteThemeInputSchema)
    .output(accountThemesSchema)
    .handler(async ({ context, input }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      await themesStore.delete(account.id, input.id)

      return themesStore.read(account.id)
    })

  const selectTheme = internalProcedure
    .route({
      method: 'PUT',
      path: '/account/theme',
      operationId: 'accounts.selectTheme',
      summary: 'Choose a theme',
      tags: ['accounts'],
    })
    .input(selectThemeInputSchema)
    .output(accountThemesSchema)
    .handler(async ({ context, input }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      await asRefusal(() => themesStore.select(account.id, input.id))

      return themesStore.read(account.id)
    })

  return { themes, saveTheme, deleteTheme, selectTheme }
}
