import { describe, expect, test } from 'bun:test'
import { renderRows } from '../src/docs/rows'

const fence = '```'

const markdown = (text: string) => ({ html: `<md>${text}</md>`, headings: [] })

describe('docs rows', () => {
  test('puts code next to the text before it', () => {
    const { html } = renderRows(['## Install', 'Run this.', `${fence}sh`, 'npm i', fence].join('\n'), markdown)

    expect(html).toContain('class="row row-split row-section"')
    expect(html).toContain('<div class="row-text"><md>## Install\nRun this.</md></div>')
  })

  test('groups several code blocks after one text, to become tabs, and keeps a JSON answer apart', () => {
    const text = ['Text', `${fence}sh`, 'a', fence, '', `${fence}ts`, 'b', fence, `${fence}json`, '{}', fence]
    const { html } = renderRows(text.join('\n'), markdown)

    expect(html).toContain(
      `<div class="code-tabs"><md>${fence}sh\na\n${fence}</md><md>${fence}ts\nb\n${fence}</md></div><md>`,
    )
  })

  test('gives an embed a row of its own, with its headings', () => {
    const embeds = { areas: { html: '<b>areas</b>', headings: [{ id: 'replay-api', text: 'Replay API' }] } }
    const { html, headings } = renderRows(['Text', `${fence}embed areas`, fence].join('\n'), markdown, embeds)

    expect(html).toContain('<div class="row"><b>areas</b></div>')
    expect(headings).toEqual([{ id: 'replay-api', text: 'Replay API' }])
  })

  test('gives a table a row of its own', () => {
    const { html } = renderRows(['Text', '', '| a | b |', '| - | - |', '| 1 | 2 |', '', 'More'].join('\n'), markdown)

    expect(html).toContain('<div class="row"><md>| a | b |\n| - | - |\n| 1 | 2 |</md></div>')
    expect(html).toContain('<md>\nMore</md>')
  })

  test('keeps a line that starts with a bar but has no table under it as text', () => {
    const { html } = renderRows(['Run it with', '| grep foo', 'to filter.'].join('\n'), markdown)

    expect(html).toBe('<div class="row"><md>Run it with\n| grep foo\nto filter.</md></div>')
  })

  test('refuses an embed that no part answers and a fence that never closes', () => {
    expect(() => renderRows([`${fence}embed missing`, fence].join('\n'), markdown)).toThrow('missing')
    expect(() => renderRows(`${fence}sh\nnpm i`, markdown)).toThrow('never closes')
  })

  test('puts a picture beside the text before it, over the code tabs', () => {
    const text = ['Text', '', '![A match](a.webp)', '', `${fence}sh`, 'a', fence, `${fence}ts`, 'b', fence]
    const { html } = renderRows(text.join('\n'), markdown)

    expect(html).toContain('<div class="row-aside"><md>![A match](a.webp)</md><div class="code-tabs">')
  })
})
