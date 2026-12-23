import { plainText } from '../../lib'

export const maximumNameLength = 24

const trailingNumber = /\s+\d+$/

function numbered(stem: string, number: number): string {
  const ending = ` ${number}`

  return `${stem.slice(0, maximumNameLength - ending.length).trimEnd()}${ending}`
}

// the name a copy starts with: the name it came from and the first number no other theme has
export function copyName(base: string, taken: string[]): string {
  const stem = base.replace(trailingNumber, '')
  let number = 2

  while (taken.includes(numbered(stem, number))) {
    number += 1
  }

  return numbered(stem, number)
}

// the name a theme is kept under: the typed one, unless it is empty or another theme has it
export function freeName(typed: string, taken: string[]): string {
  const name = plainText(typed).trim().slice(0, maximumNameLength) || 'Theme'

  return taken.includes(name) ? copyName(name, taken) : name
}
