// a payload is untrusted json until its job has parsed it, whether it just arrived or has been stored for a while

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readPayloadObject(value: unknown, jobName: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${jobName} payload must be an object`)
  }

  return value
}

export function isIntegerBetween(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum
}

export function isOneOf<Value extends string>(value: unknown, values: readonly Value[]): value is Value {
  return values.some((known) => known === value)
}

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function isPositive32BitInteger(value: unknown): value is number {
  return isPositiveInteger(value) && value <= 2_147_483_647
}

export function hasOnlyFields(payload: Record<string, unknown>, fields: readonly string[]): boolean {
  return Object.keys(payload).length === fields.length && fields.every((field) => Object.hasOwn(payload, field))
}

// duplicates pass on purpose: rows written before these checks moved here were only asked for containment
export function isSectionList<Section extends string>(
  value: unknown,
  sections: readonly Section[],
): value is Section[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > sections.length) {
    return false
  }

  return value.every((section: unknown) => sections.some((known) => known === section))
}
