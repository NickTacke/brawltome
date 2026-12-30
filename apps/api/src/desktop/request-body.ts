import type { Context, MiddlewareHandler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { z } from 'zod'

export function answerInvalidRequest(context: Context) {
  return context.json({ error: 'invalid_request' }, 400)
}

// without a limit Bun would buffer up to 128 MB before the schema refuses it
export function limitBody(maxSize: number): MiddlewareHandler {
  return bodyLimit({ maxSize, onError: answerInvalidRequest })
}

// null when the body isn't json or isn't what the schema takes
export async function readBody<TBody>(context: Context, schema: z.ZodType<TBody>): Promise<TBody | null> {
  let body: unknown

  try {
    body = await context.req.json()
  } catch {
    return null
  }

  const checked = schema.safeParse(body)

  return checked.success ? checked.data : null
}
