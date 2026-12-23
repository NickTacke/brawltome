import { z } from './zod'

export const MAX_SAVED_THEMES = 8
export const MAX_THEME_NAME_LENGTH = 24

const hexColourSchema = z.string().regex(/^#[0-9a-f]{6}$/)

// postgres can't store every control character, and none belongs in a name
const themeNameSchema = z
  .string()
  .max(MAX_THEME_NAME_LENGTH)
  .regex(/^\P{Cc}*$/u)

// the site makes the other colours of a theme from these two
const accountThemeSchema = z
  .object({
    id: z.uuid().lowercase(),
    name: themeNameSchema,
    page: hexColourSchema,
    accent: hexColourSchema,
  })
  .strict()

// a saved theme's id or the name of one the site comes with. only the site knows those, so it checks which exist
const themeIdSchema = z.string().regex(/^[a-z0-9-]{1,36}$/)

// without a selectedId the account sees the site's default: it never chose a theme, or deleted the one it chose
export const accountThemesSchema = z
  .object({ selectedId: themeIdSchema.nullable(), saved: z.array(accountThemeSchema).max(MAX_SAVED_THEMES) })
  .strict()

export const saveThemeInputSchema = accountThemeSchema

export const deleteThemeInputSchema = accountThemeSchema.pick({ id: true })

export const selectThemeInputSchema = z.object({ id: themeIdSchema }).strict()

export type AccountThemeContract = z.infer<typeof accountThemeSchema>
export type AccountThemesContract = z.infer<typeof accountThemesSchema>
