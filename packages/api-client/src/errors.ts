import { apiErrorCodes } from './generated/error-codes'
import type { ApiErrorCode } from './types'

/** `UNEXPECTED_RESPONSE`: an answer the API doesn't document, like a proxy's error page */
export type BrawltomeErrorCode = ApiErrorCode | 'UNEXPECTED_RESPONSE'

type ErrorBody = { defined?: unknown; code?: unknown; message?: unknown; data?: unknown }

export class BrawltomeApiError extends Error {
  override readonly name = 'BrawltomeApiError'
  readonly code: BrawltomeErrorCode
  readonly status: number
  /** set on `RATE_LIMITED` and `DAILY_LIMIT`: wait this long before trying again */
  readonly retryAfterSeconds: number | undefined
  readonly data: unknown

  constructor(options: {
    code: BrawltomeErrorCode
    status: number
    message: string
    retryAfterSeconds?: number
    data?: unknown
  }) {
    super(options.message)
    this.code = options.code
    this.status = options.status
    this.retryAfterSeconds = options.retryAfterSeconds
    this.data = options.data
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readErrorBody(response: Response): Promise<ErrorBody | undefined> {
  const text = await response.text().catch(() => '')

  try {
    const body: unknown = JSON.parse(text)

    return isObject(body) ? body : undefined
  } catch {
    return undefined
  }
}

function isApiErrorCode(code: unknown): code is ApiErrorCode {
  return apiErrorCodes.some((known) => known === code)
}

function readRetryAfterSeconds(body: ErrorBody | undefined, response: Response): number | undefined {
  const fromData = isObject(body?.data) ? body.data.retryAfterSeconds : undefined

  if (typeof fromData === 'number') {
    return fromData
  }

  const fromHeader = Number(response.headers.get('retry-after') ?? Number.NaN)

  return Number.isFinite(fromHeader) ? fromHeader : undefined
}

export async function readErrorResponse(response: Response): Promise<BrawltomeApiError> {
  const body = await readErrorBody(response)
  const code = body?.defined === true && isApiErrorCode(body.code) ? body.code : 'UNEXPECTED_RESPONSE'
  const message = typeof body?.message === 'string' ? body.message : `The API answered ${response.status}`

  return new BrawltomeApiError({
    code,
    status: response.status,
    message,
    retryAfterSeconds: readRetryAfterSeconds(body, response),
    data: body?.data,
  })
}

export function unexpectedResponse(response: Response, message: string): BrawltomeApiError {
  return new BrawltomeApiError({ code: 'UNEXPECTED_RESPONSE', status: response.status, message })
}
