import type { Markdown } from './markdown'
import type { PageContent } from './page'
import { renderRows } from './rows'

// the first "---" line outside a code fence, or -1
function findStepsEnd(lines: string[]): number {
  let isInFence = false

  return lines.findIndex((line) => {
    if (line.startsWith('```')) {
      isInFence = !isInFence
    }

    return !isInFence && line === '---'
  })
}

// a guide's sections are numbered steps up to its first "---" line; what follows is further reading
export function renderGuide(text: string, markdown: Markdown): PageContent {
  const lines = text.split('\n')
  const stepsEnd = findStepsEnd(lines)
  const stepsText = stepsEnd === -1 ? text : lines.slice(0, stepsEnd).join('\n')
  const restText = stepsEnd === -1 ? '' : lines.slice(stepsEnd + 1).join('\n')
  const steps = renderRows(stepsText, markdown.block)
  const rest = renderRows(restText, markdown.block)
  const title = /^# (.+)$/m.exec(text)?.[1] ?? ''

  return {
    title,
    html: `<div class="steps">${steps.html}</div>\n${rest.html}`,
    sections: [...steps.headings, ...rest.headings],
  }
}
