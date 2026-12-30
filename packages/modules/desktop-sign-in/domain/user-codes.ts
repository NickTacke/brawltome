import { randomInt } from 'node:crypto'

// the short code the app and the approve page both show. it only opens that page, the token needs the app's own secret

export type UserCode = string & { readonly brand: 'UserCode' }

// no 0 and O, and no 1, I and L, which look alike. no E, as the site's router reads 234E-5678 in an address as a number
const alphabet = 'ABCDFGHJKMNPQRSTUVWXYZ23456789'
const codeLength = 8
const codePattern = new RegExp(`^[${alphabet}]{${codeLength}}$`)

export function generateUserCode(): UserCode {
  let code = ''

  for (let index = 0; index < codeLength; index++) {
    code += alphabet[randomInt(alphabet.length)]
  }

  if (!isUserCode(code)) {
    throw new Error('generate user code: the new code does not have the shape of a code')
  }

  return code
}

// takes a code as people type it: ABCD-2345, abcd2345 or ABCD 2345
export function parseUserCode(value: string | undefined): UserCode | null {
  const code = (value ?? '').replaceAll(/[\s-]/g, '').toUpperCase()

  return isUserCode(code) ? code : null
}

function isUserCode(value: string): value is UserCode {
  return codePattern.test(value)
}

export function formatUserCode(code: UserCode): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}
