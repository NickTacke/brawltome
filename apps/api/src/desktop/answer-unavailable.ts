import type { Context } from 'hono'

// a failed read asks the app to come back, never answers with less than there is
export function answerUnavailable(context: Context) {
  context.header('retry-after', '5')

  return context.json({ error: 'temporarily_unavailable' }, 503)
}
