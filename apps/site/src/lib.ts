// some names come back from the game api as utf-8 bytes read as latin-1
export function fixEncoding(value: string | null | undefined): string {
  if (!value) {
    return ''
  }

  try {
    return decodeURIComponent(escape(value))
  } catch {
    return value
  }
}

const missingNumber = '—'
const unknownDate = 'Unknown'

export function formatWhole(value: string | bigint | number): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? BigInt(Math.trunc(value)).toLocaleString('en-GB') : missingNumber
  }

  if (typeof value === 'string' && !/^-?\d+$/.test(value)) {
    return missingNumber
  }

  return BigInt(value).toLocaleString('en-GB')
}

function isValidDate(date: Date): boolean {
  return !Number.isNaN(date.getTime())
}

// not Intl: bun says Sep and chrome says Sept, and a date that differs breaks hydration
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDay(value: string | null): string {
  if (!value) {
    return unknownDate
  }

  const date = new Date(value)

  if (!isValidDate(date)) {
    return unknownDate
  }

  return `${date.getUTCDate()} ${monthNames[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

export function formatDayAndMonth(timeMs: number): string {
  const date = new Date(timeMs)

  return `${date.getUTCDate()} ${monthNames[date.getUTCMonth()]}`
}

export function timeAgo(value: string, now = new Date()): string {
  const date = new Date(value)

  if (!isValidDate(date)) {
    return unknownDate
  }

  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (seconds < 60) {
    return 'just now'
  }

  const minutes = Math.floor(seconds / 60)

  if (minutes < 60) {
    return `${minutes} min ago`
  }

  const hours = Math.floor(minutes / 60)

  if (hours < 24) {
    return `${hours} h ago`
  }

  return `${Math.floor(hours / 24)} d ago`
}

const largestEntityId = 2_147_483_647
const canonicalIdPattern = /^[1-9]\d*$/

// null for anything the API could never know, so a bad url costs no API call
export function parseEntityId(value: string): number | null {
  if (!canonicalIdPattern.test(value)) {
    return null
  }

  const id = Number(value)

  return id <= largestEntityId ? id : null
}

// a pasted tab or line break as a space, which the api refuses in a name
export function plainText(typed: string): string {
  return typed.replaceAll(/\p{Cc}+/gu, ' ')
}

// what makes a place `1st`, `2nd`, `3rd`, `4th`
export function ordinalSuffix(place: number): string {
  const suffixes: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' }
  const lastTwo = place % 100
  const isTeen = lastTwo >= 11 && lastTwo <= 13

  return (isTeen ? undefined : suffixes[place % 10]) ?? 'th'
}
