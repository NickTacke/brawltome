import { describe, expect, test } from 'bun:test'
import { renderSchema, typeLabel } from '../src/docs/schema'

const plain = (text: string) => text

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
  })

  test('lists a union of objects by the field that tells them apart', () => {
    const event = (type: string) => ({
      type: 'object',
      properties: { type: { const: type }, step: { type: 'integer' } },
      required: ['type', 'step'],
    })

    const movement = { type: 'object', properties: { type: { enum: ['dash', 'jump'] } }, required: ['type'] }
    const html = renderSchema({ type: 'array', items: { anyOf: [event('attack'), event('ko'), movement] } }, plain)

    expect(html).toContain('type: &quot;attack&quot;')
    expect(html).toContain('type: &quot;ko&quot;')
    expect(html).toContain('type: &quot;dash&quot; | &quot;jump&quot;')
  })
})
