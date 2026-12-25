export const INT32_MAX = 2_147_483_647

export type RecordValue = Record<string, unknown>

function isRecordValue(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function record(value: unknown, path: string): RecordValue {
  if (!isRecordValue(value)) {
    throw new Error(`${path} must be an object`)
  }

  return value
}

export function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${path} must be an array`)
  }

  return value
}

export function integer(value: unknown, path: string, minimum = 0): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > INT32_MAX) {
    throw new Error(`${path} must be an integer between ${minimum} and ${INT32_MAX}`)
  }

  return value
}
