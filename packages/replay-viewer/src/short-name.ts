// the letters over a player, by the game's own rule (`_-519._-Bn` in 11.00): the first three of A to Z and 0 to 9 after
// the clan tag, "TTM | HAKAI" as HAK. an accented letter isn't one of them, so "Lícia" is LCI
const LENGTH = 3
const LETTERS = new Set('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')

const SEPARATORS = '|~=/'
const TAG_WORD = 'XXX'

const CLOSING = new Map([
  ['[', ']'],
  ['{', '}'],
  ['(', ')'],
])

// a name with more tags than this is taken from its start
const MOST_TAGS = 3

type Bracket = { from: number; to: number }

const isIn = (brackets: Bracket[], at: number) => brackets.some(({ from, to }) => at >= from && at <= to)

function bracketsIn(name: string): Bracket[] {
  return name.split('').flatMap((character, from) => {
    const closing = CLOSING.get(character)
    const to = closing === undefined ? -1 : name.indexOf(closing, from + 1)

    return to < 0 ? [] : [{ from, to }]
  })
}

function tagEndsIn(name: string, brackets: Bracket[]): number[] {
  return name.split('').flatMap((character, at) => {
    const bracket = brackets.find(({ from }) => from === at)

    if (bracket) {
      return bracket.to
    }

    if (SEPARATORS.includes(character)) {
      return at > 0 && !isIn(brackets, at) ? at : []
    }

    const isWord = name.slice(at, at + TAG_WORD.length).toUpperCase() === TAG_WORD

    return isWord ? at + TAG_WORD.length - 1 : []
  })
}

function lettersFrom(name: string, from: number, brackets: Bracket[], before = ''): string {
  let letters = before

  for (let at = from; at < name.length && letters.length < LENGTH; at++) {
    const letter = name[at].toUpperCase()

    if (!isIn(brackets, at) && LETTERS.has(letter)) {
      letters += letter
    }

    // "The Dude" is DUD
    if (letters === 'THE' && name[at + 1] === ' ') {
      letters = ''
    }
  }

  return letters
}

export function shortNameOf(name: string): string {
  const brackets = bracketsIn(name)
  const ends = name.length > LENGTH ? tagEndsIn(name, brackets) : []
  let letters = ''

  for (const end of ends.length > MOST_TAGS ? [] : ends.reverse()) {
    letters = lettersFrom(name, end + 1, brackets)

    if (letters.length === LENGTH) {
      return letters
    }
  }

  // the game goes on from the start with the letters it has: "AB|CD" is CDA
  const shown = lettersFrom(name, 0, [], letters)

  return shown || Array.from(name.toUpperCase()).slice(0, LENGTH).join('')
}
