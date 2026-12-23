import { createPostgresAccounts, requireAccount } from '@brawltome/accounts'
import type { AccountApiContract } from '@brawltome/contracts'
import { accountApiSchema, createdApiKeySchema, newApiKeyInputSchema } from '@brawltome/contracts'
import { internalProcedure } from '@brawltome/foundation'
import { ORPCError } from '@orpc/server'
import { z } from 'zod'
import { createAccountKey, deleteAccountKey, findAccountClientId, listAccountKeys } from '../db/account-keys'
import type { AccountKey } from '../domain/clients'
import { TooManyKeysError } from '../domain/clients'
import type { ApiKeysRuntime } from './runtime'

function toKeyContract({ id, name, prefix, createdAt, lastUsedAt }: AccountKey): AccountApiContract['keys'][number] {
  return { id, name, prefix, createdAt: createdAt.toISOString(), lastUsedAt: lastUsedAt?.toISOString() ?? null }
}

// what the account page of the site calls. every write answers with all keys, so the page shows what other devices
// changed in between
export function createAccountApiProcedures({ database, apiKeys }: ApiKeysRuntime) {
  const { accounts } = createPostgresAccounts(database)
  const { sql } = database

  async function readUsage(accountId: string): Promise<AccountApiContract['usage']> {
    const clientId = await findAccountClientId(sql, accountId)

    return Promise.all(apiKeys.usageReaders.map((read) => read(clientId)))
  }

  async function readAccountApi(accountId: string): Promise<AccountApiContract> {
    const [keys, usage] = await Promise.all([listAccountKeys(sql, accountId), readUsage(accountId)])

    return { keys: keys.map(toKeyContract), usage }
  }

  const account = internalProcedure
    .route({
      method: 'GET',
      path: '/account/api',
      operationId: 'apiKeys.account',
      summary: 'API keys and use of an account',
      tags: ['accounts'],
    })
    .output(accountApiSchema)
    .handler(async ({ context }) => {
      const { id } = await requireAccount(accounts, context.visitorSessionToken)

      return readAccountApi(id)
    })

  const createKey = internalProcedure
    .route({
      method: 'POST',
      path: '/account/api/keys',
      operationId: 'apiKeys.createKey',
      summary: 'Make an API key',
      tags: ['accounts'],
    })
    .input(newApiKeyInputSchema)
    .output(createdApiKeySchema)
    .handler(async ({ context, input }) => {
      const { id } = await requireAccount(accounts, context.visitorSessionToken)

      // before the key is made, since nothing may fail between making it and showing it
      const usage = await readUsage(id)

      try {
        const { key, keys } = await createAccountKey(sql, id, input.name)

        return { secret: key, api: { keys: keys.map(toKeyContract), usage } }
      } catch (error) {
        throw error instanceof TooManyKeysError ? new ORPCError('BAD_REQUEST', { message: error.message }) : error
      }
    })

  const deleteKey = internalProcedure
    .route({
      method: 'DELETE',
      path: '/account/api/keys/{id}',
      operationId: 'apiKeys.deleteKey',
      summary: 'Delete an API key',
      tags: ['accounts'],
    })
    .input(z.object({ id: z.uuid() }))
    .output(accountApiSchema)
    .handler(async ({ context, input }) => {
      const { id } = await requireAccount(accounts, context.visitorSessionToken)

      await deleteAccountKey(sql, id, input.id)

      return readAccountApi(id)
    })

  return { account, createKey, deleteKey }
}
