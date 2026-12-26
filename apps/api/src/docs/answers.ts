import guildsAnswers from './content/answers/guilds.json'
import legendsAnswers from './content/answers/legends.json'
import playersAnswers from './content/answers/players.json'
import replaysAnswers from './content/answers/replays.json'

// what each operation answers, cut from real answers to the first few entries of each list; a test checks every
// public operation with a JSON answer has one, and that it fits the contract
export const answerExamples: Record<string, unknown> = {
  ...playersAnswers,
  ...legendsAnswers,
  ...guildsAnswers,
  ...replaysAnswers,
}

// characters of 13px mono across the narrower examples column; a list or object that fits stays on one line, so a
// series of [step, value] pairs reads as a row
const lineWidth = 52

export function formatAnswer(value: unknown): string {
  return formatValue(value, '', 0)
}

// prefixLength: what comes before the value on its line, the indent and any key; one more is kept for a comma
function formatValue(value: unknown, indent: string, prefixLength: number): string {
  const flat = JSON.stringify(value)

  if (value === null || typeof value !== 'object' || prefixLength + flat.length < lineWidth) {
    return flat
  }

  const inner = `${indent}  `

  if (Array.isArray(value)) {
    const items = value.map((item) => formatValue(item, inner, inner.length))

    return wrap('[', items, ']', indent, inner)
  }

  const entries = Object.entries(value).map(([key, item]) => {
    const label = `${JSON.stringify(key)}: `

    return `${label}${formatValue(item, inner, inner.length + label.length)}`
  })

  return wrap('{', entries, '}', indent, inner)
}

function wrap(open: string, entries: string[], close: string, indent: string, inner: string): string {
  return `${open}\n${entries.map((entry) => `${inner}${entry}`).join(',\n')}\n${indent}${close}`
}
