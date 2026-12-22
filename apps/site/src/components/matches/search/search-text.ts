import type { MAX_SEARCH_LENGTH, MAX_SEARCH_WORDS } from '@brawltome/contracts'

// what the api takes. here again for the route: importing it would put every contract in the site's main script
const maxLength: typeof MAX_SEARCH_LENGTH = 100
const maxWords: typeof MAX_SEARCH_WORDS = 6

const words = new RegExp(String.raw`^\s*(?:\S+\s+){0,${maxWords - 1}}\S*`)

// the field takes no more than can be searched for, so what it shows is what was found
export function searchableText(typed: string): string {
  const [taken = ''] = words.exec(typed.slice(0, maxLength)) ?? []

  return taken
}

// the text as the address has it, or none when there is nothing to search for
export function addressText(typed: string): string | undefined {
  const text = searchableText(typed.replaceAll('\0', ' ')).trim().replaceAll(/\s+/g, ' ')

  return text === '' ? undefined : text
}

// the router reads 123, true and null in an address as what they are in json, not as text
export function textInAddress(value: unknown): string | undefined {
  const isText = value === null || ['string', 'number', 'boolean'].includes(typeof value)

  return isText ? addressText(String(value)) : undefined
}
