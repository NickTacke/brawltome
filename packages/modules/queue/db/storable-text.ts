// postgres text and jsonb reject NUL, and names from the source can carry one into an error. the replacement
// character keeps a trace that something was there
const nul = '\u0000'
const replacement = '\uFFFD'

export function replaceNul(text: string): string {
  return text.replaceAll(nul, replacement)
}

type StorableJson = string | number | boolean | null | StorableJson[] | { [key: string]: StorableJson }

/** A copy of a JSON value with NUL replaced in every string, object keys included. */
export function replaceNulInJson(value: StorableJson): StorableJson {
  if (typeof value === 'string') {
    return replaceNul(value)
  }

  if (Array.isArray(value)) {
    return value.map((item) => replaceNulInJson(item))
  }

  if (value === null || typeof value !== 'object') {
    return value
  }

  const entries = Object.entries(value).map(([key, field]): [string, StorableJson] => [
    replaceNul(key),
    replaceNulInJson(field),
  ])

  return Object.fromEntries(entries)
}
