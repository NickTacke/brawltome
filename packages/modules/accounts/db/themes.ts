import type { Database, TransactionSql } from '@brawltome/foundation'
import type { AccountThemes, ThemesStore } from '../domain/themes'
import { isSavedThemeId, MAX_SAVED_THEMES, TooManyThemesError, UnknownThemeError } from '../domain/themes'

// one account's theme writes run one after another, so what a write checked still holds when it writes
async function lockThemes(transaction: TransactionSql, accountId: string): Promise<void> {
  await transaction`SELECT pg_advisory_xact_lock(hashtextextended(${`account:${accountId}`}, 0))`
}

async function requireRoom(transaction: TransactionSql, accountId: string, themeId: string): Promise<void> {
  const [others] = await transaction<Array<{ count: number }>>`
    SELECT count(*)::int AS count
    FROM accounts.themes
    WHERE account_id = ${accountId} AND id <> ${themeId}
  `

  if (others && others.count >= MAX_SAVED_THEMES) {
    throw new TooManyThemesError()
  }
}

async function requireSaved(transaction: TransactionSql, accountId: string, themeId: string): Promise<void> {
  const [saved] = await transaction`
    SELECT id FROM accounts.themes WHERE account_id = ${accountId} AND id = ${themeId}
  `

  if (!saved) {
    throw new UnknownThemeError(themeId)
  }
}

export function createPostgresThemesStore({ sql }: Database): ThemesStore {
  return {
    // one statement, so the selected theme is always among the saved ones it is read with
    async read(accountId) {
      const [themes] = await sql<AccountThemes[]>`
        SELECT account.selected_theme_id AS "selectedId",
               coalesce(
                 jsonb_agg(
                   jsonb_build_object('id', theme.id, 'name', theme.name, 'page', theme.page, 'accent', theme.accent)
                   ORDER BY theme.created_at, theme.id
                 ) FILTER (WHERE theme.id IS NOT NULL),
                 '[]'
               ) AS saved
        FROM accounts.users account
        LEFT JOIN accounts.themes theme ON theme.account_id = account.id
        WHERE account.id = ${accountId}
        GROUP BY account.id
      `

      return themes ?? { selectedId: null, saved: [] }
    },

    async save(accountId, { id, name, page, accent }) {
      await sql.begin(async (transaction) => {
        await lockThemes(transaction, accountId)
        await requireRoom(transaction, accountId, id)

        await transaction`
          INSERT INTO accounts.themes (account_id, id, name, page, accent)
          VALUES (${accountId}, ${id}, ${name}, ${page}, ${accent})
          ON CONFLICT (account_id, id) DO UPDATE
          SET name = EXCLUDED.name, page = EXCLUDED.page, accent = EXCLUDED.accent
        `
      })
    },

    async delete(accountId, themeId) {
      await sql.begin(async (transaction) => {
        await lockThemes(transaction, accountId)
        await transaction`DELETE FROM accounts.themes WHERE account_id = ${accountId} AND id = ${themeId}`

        await transaction`
          UPDATE accounts.users SET selected_theme_id = NULL
          WHERE id = ${accountId} AND selected_theme_id = ${themeId}
        `
      })
    },

    async select(accountId, themeId) {
      await sql.begin(async (transaction) => {
        await lockThemes(transaction, accountId)

        if (isSavedThemeId(themeId)) {
          await requireSaved(transaction, accountId, themeId)
        }

        await transaction`UPDATE accounts.users SET selected_theme_id = ${themeId} WHERE id = ${accountId}`
      })
    },
  }
}
