import { escapeHtml } from './markdown'

export type Schema = {
  type?: string
  format?: string
  description?: string
  const?: unknown
  enum?: unknown[]
  default?: unknown
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  prefixItems?: Schema[]
  anyOf?: Schema[]
  oneOf?: Schema[]
  additionalProperties?: Schema | boolean
}

export type InlineRenderer = (markdown: string) => string

function variantsOf(schema: Schema): Schema[] {
  return schema.anyOf ?? schema.oneOf ?? []
}

function isNull(schema: Schema): boolean {
  return schema.type === 'null'
}

function withoutNull(schema: Schema): { schema: Schema; isNullable: boolean } {
  const variants = variantsOf(schema)
  const others = variants.filter((variant) => !isNull(variant))

  if (variants.length === 2 && others.length === 1) {
    return { schema: { ...others[0], description: schema.description ?? others[0].description }, isNullable: true }
  }

  return { schema, isNullable: false }
}

function isObject(schema: Schema): boolean {
  return schema.properties !== undefined
}

function isFixedValue(schema: Schema | undefined): boolean {
  return schema?.const !== undefined || schema?.enum !== undefined
}

// a union of objects told apart by one field of fixed values, like the events by `type`
function discriminatorOf(variants: Schema[]): string | undefined {
  const first = variants[0]?.properties ?? {}

  return Object.keys(first).find((name) => variants.every((variant) => isFixedValue(variant.properties?.[name])))
}

export function typeLabel(schema: Schema): string {
  const { schema: inner, isNullable } = withoutNull(schema)
  const label = baseTypeLabel(inner)

  return isNullable ? `${label} or null` : label
}

function baseTypeLabel(schema: Schema): string {
  if (schema.const !== undefined) {
    return JSON.stringify(schema.const)
  }

  if (schema.enum) {
    return schema.enum.map((value) => JSON.stringify(value)).join(' | ')
  }

  const variants = variantsOf(schema)

  if (variants.length > 0) {
    const labels = new Set(variants.map(typeLabel))

    return [...labels].join(' | ')
  }

  if (schema.prefixItems) {
    return `[${schema.prefixItems.map(typeLabel).join(', ')}]`
  }

  if (schema.type === 'array') {
    return arrayTypeLabel(schema)
  }

  return plainTypeLabel(schema)
}

function arrayTypeLabel(schema: Schema): string {
  const item = schema.items ? typeLabel(schema.items) : 'any'
  const needsParentheses = item.includes(' | ') || item.endsWith(' or null')

  return needsParentheses ? `(${item})[]` : `${item}[]`
}

function plainTypeLabel(schema: Schema): string {
  if (isObject(schema)) {
    return 'object'
  }

  if (typeof schema.additionalProperties === 'object') {
    return `{ [key]: ${typeLabel(schema.additionalProperties)} }`
  }

  if (schema.format === 'binary') {
    return 'file'
  }

  if (schema.format) {
    return `${schema.type ?? 'any'} (${schema.format})`
  }

  return schema.type ?? 'any'
}

// the object whose fields are worth listing under a field: its own, or its items', or its record values'
function nestedObjectOf(schema: Schema): Schema | undefined {
  const { schema: inner } = withoutNull(schema)

  if (isObject(inner)) {
    return inner
  }

  if (inner.type === 'array' && inner.items) {
    return nestedObjectOf(inner.items)
  }

  if (typeof inner.additionalProperties === 'object') {
    return nestedObjectOf(inner.additionalProperties)
  }

  return undefined
}

function nestedUnionOf(schema: Schema): Schema[] | undefined {
  const { schema: inner } = withoutNull(schema)
  const target = inner.type === 'array' && inner.items ? inner.items : inner
  const variants = variantsOf(target).filter((variant) => !isNull(variant))

  if (variants.length > 1 && variants.every(isObject)) {
    return variants
  }

  return undefined
}

function arrayOf(schema: Schema, itemLabel: string): string {
  const { schema: inner, isNullable } = withoutNull(schema)
  const label = inner.type === 'array' ? `${itemLabel}[]` : itemLabel

  return isNullable ? `${label} or null` : label
}

function countLabel(count: number, noun: string): string {
  return count === 1 ? `1 ${noun}` : `${count} ${noun}s`
}

function renderChildren(label: string, children: string): string {
  return `<details class="field-children"><summary>${label}</summary>${children}</details>`
}

function renderFieldChildren(schema: Schema, inline: InlineRenderer): string {
  const union = nestedUnionOf(schema)

  if (union) {
    return renderChildren(countLabel(union.length, 'variant'), renderUnion(union, inline))
  }

  const nested = nestedObjectOf(schema)

  if (nested) {
    const count = Object.keys(nested.properties ?? {}).length

    return renderChildren(countLabel(count, 'field'), renderFields(nested, inline))
  }

  return ''
}

function renderField(name: string, schema: Schema, isRequired: boolean, inline: InlineRenderer): string {
  const type = nestedUnionOf(schema) ? arrayOf(schema, 'object') : typeLabel(schema)
  const optional = isRequired ? '' : ' <span class="field-optional">optional</span>'
  const description = schema.description ? `<div class="field-description">${inline(schema.description)}</div>` : ''
  const head = `<div class="field-head"><code class="field-name">${escapeHtml(name)}</code> <span class="field-type">${escapeHtml(type)}</span>${optional}</div>`

  return `<li>${head}${description}${renderFieldChildren(schema, inline)}</li>`
}

export function renderFields(schema: Schema, inline: InlineRenderer): string {
  const required = new Set(schema.required ?? [])

  const fields = Object.entries(schema.properties ?? {}).map(([name, field]) =>
    renderField(name, field, required.has(name), inline),
  )

  return `<ul class="fields">${fields.join('')}</ul>`
}

function renderUnion(variants: Schema[], inline: InlineRenderer): string {
  const discriminator = discriminatorOf(variants)

  const items = variants.map((variant, index) => {
    const discriminatorValue = discriminator ? variant.properties?.[discriminator] : undefined
    const label = discriminatorValue ? `${discriminator}: ${typeLabel(discriminatorValue)}` : `variant ${index + 1}`

    return `<li><details class="variant"><summary><code class="field-name">${escapeHtml(label)}</code></summary>${renderFields(variant, inline)}</details></li>`
  })

  return `<ul class="fields">${items.join('')}</ul>`
}

export function renderSchema(schema: Schema, inline: InlineRenderer): string {
  const union = nestedUnionOf(schema)

  if (union) {
    return renderUnion(union, inline)
  }

  const nested = nestedObjectOf(schema)

  if (nested) {
    return renderFields(nested, inline)
  }

  return `<p class="field-type">${escapeHtml(typeLabel(schema))}</p>`
}
