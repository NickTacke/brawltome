import { describe, expect, test } from 'bun:test'
import { renderFields, renderSchema, typeLabel } from '../src/docs/schema'

const plain = (text: string) => text

function textOf(html: string): string {
  return html.replaceAll(/<[^>]+>/g, '')
}

describe('docs schema', () => {
  test('names nullable, tuple, record and file types', () => {
    expect(typeLabel({ anyOf: [{ type: 'number' }, { type: 'null' }] })).toBe('number or null')

    expect(typeLabel({ type: 'array', items: { prefixItems: [{ type: 'integer' }, { type: 'string' }] } })).toBe(
      '[integer, string][]',
    )

    expect(typeLabel({ type: 'object', additionalProperties: { type: 'string' } })).toBe('{ [key]: string }')
    expect(typeLabel({ type: 'string', format: 'binary' })).toBe('file')
    expect(typeLabel({ enum: ['queued', 'done'] })).toBe('"queued" | "done"')
  })

  test('marks fields that may be left out', () => {
    const html = renderSchema(
      { type: 'object', properties: { id: { type: 'string' }, failure: { type: 'string' } }, required: ['id'] },
      plain,
    )

    expect(html.match(/>optional</g)?.length).toBe(1)
    expect(html).not.toContain('>required<')
  })

  test('marks what a request needs, and null apart from the type', () => {
    const html = renderFields(
      {
        type: 'object',
        properties: {
          file: { type: 'string', format: 'binary' },
          note: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        },
        required: ['file'],
      },
      plain,
      'request',
    )

    expect(html.match(/>required</g)?.length).toBe(1)
    expect(html.match(/>optional</g)?.length).toBe(1)
    expect(html.match(/>nullable</g)?.length).toBe(1)
    expect(textOf(html)).not.toContain('or null')
  })

  test('says how many fields a nested object opens to', () => {
    const html = renderSchema(
      {
        type: 'object',
        properties: { art: { type: 'object', properties: { status: { enum: ['queued', 'ready'] } } } },
      },
      plain,
    )

    expect(html).toContain('Show 1 field<')
    expect(html).toContain('Hide 1 field<')
    expect(html).toContain('<span class="literal">&quot;queued&quot;</span>')
  })

  test('lists a union of objects by the field that tells them apart', () => {
    const event = (type: string) => ({
      type: 'object',
      properties: { type: { const: type }, step: { type: 'integer' } },
      required: ['type', 'step'],
    })

    const movement = { type: 'object', properties: { type: { enum: ['dash', 'jump'] } }, required: ['type'] }
    const html = renderSchema({ type: 'array', items: { anyOf: [event('attack'), event('ko'), movement] } }, plain)

    const text = textOf(html)

    expect(text).toContain('type: &quot;attack&quot;')
    expect(text).toContain('type: &quot;ko&quot;')
    expect(text).toContain('type: &quot;dash&quot; | &quot;jump&quot;')
  })

  test('keeps a nullable object or union open to its children', () => {
    const point = { type: 'object', properties: { x: { type: 'number' } }, required: ['x'] }
    const dash = { type: 'object', properties: { type: { const: 'dash' } }, required: ['type'] }
    const jump = { type: 'object', properties: { type: { const: 'jump' } }, required: ['type'] }

    const schema = {
      type: 'object',
      properties: {
        point: { anyOf: [point, { type: 'null' }] },
        event: { anyOf: [dash, jump, { type: 'null' }] },
      },
      required: ['point', 'event'],
    }

    const text = textOf(renderFields(schema, plain))

    expect(text).toContain('point object nullable')
    expect(text).toContain('Show 1 field')
    expect(text).toContain('event object nullable')
    expect(text).toContain('Show 2 variants')
  })

  test('colours values, not the numbers inside a type name', () => {
    const schema = {
      type: 'object',
      properties: { at: { type: 'string', format: 'iso-8601' }, side: { enum: [-1, 1] } },
      required: ['at', 'side'],
    }

    const html = renderFields(schema, plain)

    expect(html).toContain('iso-8601')
    expect(html).toContain('<span class="literal">-1</span>')
  })
})
