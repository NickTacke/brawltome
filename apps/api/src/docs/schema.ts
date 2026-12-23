import { escapeHtml } from './html'

export type Schema = {
  type?: string
  format?: string
  description?: string
  const?: unknown
  enum?: unknown[]
  default?: unknown
  examples?: unknown[]
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  prefixItems?: Schema[]
  anyOf?: Schema[]
  oneOf?: Schema[]
  additionalProperties?: Schema | boolean
}

export type InlineRenderer = (markdown: string) => string

// what a request needs is marked `required`; an answer only marks what may be missing
export type FieldKind = 'request' | 'answer'

type FieldContext = { inline: InlineRenderer; kind: FieldKind }

function variantsOf(schema: Schema): Schema[] {
  return schema.anyOf ?? schema.oneOf ?? []
}

function isNull(schema: Schema): boolean {
  return schema.type === 'null'
}

function withoutNull(schema: Schema): { schema: Schema; isNullable: boolean } {
  const variants = variantsOf(schema)
  const others = variants.filter((variant) => !isNull(variant))

  if (others.length === variants.length) {
    return { schema, isNullable: false }
  }

  if (others.length === 1) {
    return { schema: { ...others[0], description: schema.description ?? others[0].description }, isNullable: true }
  }

  const rest = schema.anyOf ? { ...schema, anyOf: others } : { ...schema, oneOf: others }

  return { schema: rest, isNullable: true }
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

// a number counts only where a value starts, so the 8601 in "iso-8601" stays part of the type
const literalValue = /("(?:[^"\\]|\\.)*"|(?<=^|[\s|[(])-?\d+(?:\.\d+)?\b|\b(?:true|false|null)\b)/

// literal values get their own colour, apart from the type names around them
function renderType(label: string): string {
  const parts = label.split(literalValue).map((part, index) => {
    const isLiteral = index % 2 === 1

    if (isLiteral) {
      return `<span class="literal">${escapeHtml(part)}</span>`
    }

    return escapeHtml(part).replaceAll(' | ', '<span class="type-or"> | </span>')
  })

  return `<span class="field-type">${parts.join('')}</span>`
}

// both labels are in the page and the open state picks one, so the toggle reads right without the script
function renderChildren(count: string, children: string): string {
  const summary = `<summary><span class="when-closed">Show ${count}</span><span class="when-open">Hide ${count}</span></summary>`

  return `<details class="field-children">${summary}${children}</details>`
}

function renderFieldChildren(schema: Schema, context: FieldContext): string {
  const union = nestedUnionOf(schema)

  if (union) {
    return renderChildren(countLabel(union.length, 'variant'), renderUnion(union, context))
  }

  const nested = nestedObjectOf(schema)

  if (nested) {
    return renderChildren(countLabel(countFields(nested), 'field'), renderFieldList(nested, context))
  }

  return ''
}

function countFields(schema: Schema): number {
  return Object.keys(schema.properties ?? {}).length
}

function renderFlags(isRequired: boolean, isNullable: boolean, kind: FieldKind): string {
  const flags: string[] = []

  if (isRequired && kind === 'request') {
    flags.push('<span class="field-flag is-required">required</span>')
  }

  if (!isRequired) {
    flags.push('<span class="field-flag">optional</span>')
  }

  if (isNullable) {
    flags.push('<span class="field-flag">nullable</span>')
  }

  return flags.join(' ')
}

// an answer always has its value, so only a request says what it falls back to
function renderDefault(schema: Schema, kind: FieldKind): string {
  if (schema.default === undefined || kind === 'answer') {
    return ''
  }

  return ` <span class="field-flag">default ${renderType(JSON.stringify(schema.default))}</span>`
}

function renderField(name: string, schema: Schema, isRequired: boolean, context: FieldContext): string {
  const { schema: inner, isNullable } = withoutNull(schema)
  const type = nestedUnionOf(inner) ? arrayOf(inner, 'object') : typeLabel(inner)
  const fallback = renderDefault(schema.default === undefined ? inner : schema, context.kind)
  const flags = `${renderFlags(isRequired, isNullable, context.kind)}${fallback}`
  const head = `<div class="field-head"><code class="field-name">${escapeHtml(name)}</code> ${renderType(type)} ${flags}</div>`

  const description = inner.description
    ? `<div class="field-description">${context.inline(inner.description)}</div>`
    : ''

  return `<li>${head}${description}${renderFieldChildren(schema, context)}</li>`
}

function renderFieldList(schema: Schema, context: FieldContext): string {
  const required = new Set(schema.required ?? [])

  const fields = Object.entries(schema.properties ?? {}).map(([name, field]) =>
    renderField(name, field, required.has(name), context),
  )

  return `<ul class="fields">${fields.join('')}</ul>`
}

export function renderFields(schema: Schema, inline: InlineRenderer, kind: FieldKind = 'answer'): string {
  return renderFieldList(schema, { inline, kind })
}

function renderVariantLabel(variant: Schema, discriminator: string | undefined, index: number): string {
  const value = discriminator ? variant.properties?.[discriminator] : undefined

  if (!discriminator || !value) {
    return `<code class="field-name">variant ${index + 1}</code>`
  }

  return `<code class="field-name">${escapeHtml(discriminator)}</code><span class="type-or">: </span>${renderType(typeLabel(value))}`
}

function renderUnion(variants: Schema[], context: FieldContext): string {
  const discriminator = discriminatorOf(variants)

  const items = variants.map((variant, index) => {
    const label = renderVariantLabel(variant, discriminator, index)
    const count = countLabel(countFields(variant), 'field')
    const summary = `<summary><span class="variant-label">${label}</span> <span class="variant-count">${count}</span></summary>`

    return `<li><details class="variant">${summary}${renderFieldList(variant, context)}</details></li>`
  })

  return `<ul class="fields variants">${items.join('')}</ul>`
}

export function renderSchema(schema: Schema, inline: InlineRenderer): string {
  const context: FieldContext = { inline, kind: 'answer' }
  const union = nestedUnionOf(schema)

  if (union) {
    return renderUnion(union, context)
  }

  const nested = nestedObjectOf(schema)

  if (nested) {
    return renderFieldList(nested, context)
  }

  return `<p class="answer-type">${renderType(typeLabel(schema))}</p>`
}
