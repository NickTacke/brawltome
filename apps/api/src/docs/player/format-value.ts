const lineLength = 44
const listedItems = 3

type Entries = { open: string; close: string; items: string[] }

function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100)
}

function entriesOf(value: object): Entries {
  if (!Array.isArray(value)) {
    const items = Object.entries(value).map(([key, item]) => `${key}: ${formatValue(item)}`)

    return { open: '{', close: '}', items }
  }

  // a matrix or a colour shows whole, a list of things only its first few
  const isNumbers = value.every((item) => typeof item === 'number')
  const listed = isNumbers ? value : value.slice(0, listedItems)
  const rest = value.length - listed.length

  return {
    open: '[',
    close: ']',
    items: [...listed.map(formatValue), ...(rest > 0 ? [`/* ${rest} more */`] : [])],
  }
}

function indent(text: string): string {
  return text.replaceAll('\n', '\n  ')
}

// a value as code, on one line where it fits, its numbers cut to two decimals
export function formatValue(value: unknown): string {
  if (typeof value === 'number') {
    return formatNumber(value)
  }

  if (typeof value === 'string') {
    return `'${value}'`
  }

  if (typeof value !== 'object' || value === null) {
    return String(value)
  }

  const { open, close, items } = entriesOf(value)

  if (items.length === 0) {
    return `${open}${close}`
  }

  const pad = open === '{' ? ' ' : ''
  const line = `${open}${pad}${items.join(', ')}${pad}${close}`

  if (line.length <= lineLength && !line.includes('\n')) {
    return line
  }

  return `${open}\n${items.map((item) => `  ${indent(item)}${item.startsWith('/*') ? '' : ','}`).join('\n')}\n${close}`
}
