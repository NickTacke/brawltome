import { describe, expect, test } from 'bun:test'
import { renderGuide } from '../src/docs/guide'

const fence = '```'

const block = (text: string) => ({ html: `<md>${text}</md>`, headings: [] })

const markdown = { block, inline: (text: string) => text }

describe('docs guide', () => {
  test('ends the steps at the first rule outside a code block', () => {
    const text = ['# Guide', '## Step', 'Text', `${fence}yaml`, '---', 'a: 1', fence, '---', '## Later', 'More']
    const { html } = renderGuide(text.join('\n'), markdown)
    const [steps, rest] = html.split('</div></div>\n')

    expect(steps).toContain(`${fence}yaml\n---\na: 1\n${fence}`)
    expect(rest).toContain('## Later')
    expect(steps).not.toContain('## Later')
  })

  test('reads a guide without a rule as all steps', () => {
    const { html, title } = renderGuide(['# Guide', '## Step', 'Text'].join('\n'), markdown)

    expect(title).toBe('Guide')
    expect(html).toEndWith('<md>## Step\nText</md></div></div>\n')
  })
})
