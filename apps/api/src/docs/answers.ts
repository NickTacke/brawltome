import replayApiAnswers from './content/answers/replay-api.json'

// what each operation answers, cut from real matches to the first few entries of each list; a test checks every
// public operation with a JSON answer has one, and that it fits the contract
export const answerExamples: Record<string, unknown> = { ...replayApiAnswers }

// a list or object that fits on one line stays on one, so a series of [step, value] pairs reads as a row
const lineWidth = 64

export function formatAnswer(value: unknown, indent = ''): string {
  const flat = JSON.stringify(value)

  if (value === null || typeof value !== 'object' || indent.length + flat.length <= lineWidth) {
    return flat
  }

  const inner = `${indent}  `

  if (Array.isArray(value)) {
    const items = value.map((item) => formatAnswer(item, inner))

    return wrap('[', items, ']', indent)
  }

  const entries = Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${formatAnswer(item, inner)}`)

  return wrap('{', entries, '}', indent)
}

function wrap(open: string, entries: string[], close: string, indent: string): string {
  const inner = `${indent}  `

  return `${open}\n${entries.map((entry) => `${inner}${entry}`).join(',\n')}\n${indent}${close}`
}
