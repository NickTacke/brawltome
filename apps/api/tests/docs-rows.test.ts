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

  test('in sections, keeps a heading with the text after its code and stacks its code', () => {
    const text = ['## Install', `${fence}sh`, 'npm i', fence, 'No dependencies.', `${fence}ts`, 'a', fence]
    const { html } = renderRows(text.join('\n'), markdown, {}, 'sections')

    expect(html).toContain('<div class="row-text"><md>## Install</md>\n<md>No dependencies.</md></div>')
    expect(html).toContain(`<md>${fence}sh\nnpm i\n${fence}</md><md>${fence}ts\na\n${fence}</md>`)
    expect(html).not.toContain('code-tabs')
  })

  test('in sections, starts a row at text that follows its own code', () => {
    const text = [
      '## Example',
      'Answer a route:',
      `${fence}ts`,
      'a',
      fence,
      'and point the viewer at it:',
      `${fence}tsx`,
      'b',
      fence,
    ]

    const { html } = renderRows(text.join('\n'), markdown, {}, 'sections')

    expect(html.match(/class="row row-split/g)).toHaveLength(2)
    expect(html).toContain('<div class="row row-split"><div class="row-text"><md>and point the viewer at it:</md>')
  })

  test('in sections, puts a table beside its text and a subsection in a row of its own', () => {
    const text = ['## API', 'Text.', '| a |', '| - |', '| 1 |', '### The stage', 'More.', '| b |', '| - |', '| 2 |']
    const { html } = renderRows(text.join('\n'), markdown, {}, 'sections')

    expect(html.startsWith('<div class="readme">')).toBe(true)
    expect(html).toContain('<div class="row-text"><md>## API\nText.</md></div><div class="row-aside"><md>| a |')

    expect(html).toContain(
      '<div class="row row-split row-subsection"><div class="row-text"><md>### The stage\nMore.</md>',
    )
  })

  test('in sections, puts the text of a section with nothing beside it in the wide column', () => {
    const { html } = renderRows(['## Styling', 'Plain text.'].join('\n'), markdown, {}, 'sections')

    expect(html).toContain('<div class="row-text"><md>## Styling</md></div><div class="row-aside"><md>Plain text.</md>')
  })

  test('in sections, puts a table under a heading that has no text', () => {
    const { html } = renderRows(['## API', '| a |', '| - |', '| 1 |'].join('\n'), markdown, {}, 'sections')

    expect(html).toContain('<div class="row row-section"><md>## API</md>\n<md>| a |\n| - |\n| 1 |</md></div>')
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

  test('in sections, gives three pictures in a row the page under the text, and two the wide column', () => {
    const rowOf = (count: number) => ['| a |', '| - |', `|${' ![x](x.webp) |'.repeat(count)}`].join('\n')
    const wide = renderRows(['## Overlays', 'Text', '', rowOf(3)].join('\n'), markdown, {}, 'sections')
    const narrow = renderRows(['## Overlays', 'Text', '', rowOf(2)].join('\n'), markdown, {}, 'sections')

    expect(wide.html).toContain('<div class="row row-section"><md>## Overlays\nText\n</md>')
    expect(narrow.html).toContain('class="row row-split row-section"')
  })

  test('in sections, keeps text that introduces a second table under the first one', () => {
    const table = (cell: string) => ['| a |', '| - |', `| ${cell} |`, '']
    const text = ['## Types', ...table('first'), 'Their parts have names too:', '', ...table('second')]
    const { html } = renderRows(text.join('\n'), markdown, {}, 'sections')

    expect(html.indexOf('first')).toBeLessThan(html.indexOf('Their parts'))
    expect(html.indexOf('Their parts')).toBeLessThan(html.indexOf('second'))
  })
})
