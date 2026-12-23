export type JsonObject = Record<string, unknown>

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// zod's int() bounds a number to the safe integers, and reference pages show that bound as the example value
function dropSafeIntegerBounds(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(dropSafeIntegerBounds)

    return
  }

  if (!isJsonObject(value)) {
    return
  }

  if (value.minimum === Number.MIN_SAFE_INTEGER) {
    delete value.minimum
  }

  if (value.maximum === Number.MAX_SAFE_INTEGER) {
    delete value.maximum
  }

  Object.values(value).forEach(dropSafeIntegerBounds)
}

function listOperations(document: JsonObject): JsonObject[] {
  const paths = isJsonObject(document.paths) ? Object.values(document.paths) : []

  return paths.flatMap((path) => (isJsonObject(path) ? Object.values(path) : [])).filter(isJsonObject)
}

// oRPC says every query parameter may be empty and unencoded, but a `+` in a time then arrives as a space
function dropLooseQueryRules(document: JsonObject): void {
  for (const { parameters } of listOperations(document)) {
    const described = Array.isArray(parameters) ? parameters.filter(isJsonObject) : []

    for (const parameter of described) {
      delete parameter.allowEmptyValue
      delete parameter.allowReserved
    }
  }
}

function listErrorCodes(response: JsonObject): string[] {
  const content = isJsonObject(response.content) ? response.content['application/json'] : undefined
  const schema = isJsonObject(content) ? content.schema : undefined

  if (!isJsonObject(schema)) {
    return []
  }

  const variants = Array.isArray(schema.oneOf) ? schema.oneOf : [schema]

  return variants.flatMap((variant) => {
    const code = isJsonObject(variant) && isJsonObject(variant.properties) ? variant.properties.code : undefined

    return isJsonObject(code) && typeof code.const === 'string' ? [code.const] : []
  })
}

// oRPC describes an error response by its status alone; the codes it can carry say more
function describeErrorResponses(document: JsonObject): void {
  for (const operation of listOperations(document)) {
    const responses = isJsonObject(operation.responses) ? operation.responses : {}

    for (const [status, response] of Object.entries(responses)) {
      if (!isJsonObject(response) || response.description !== status) {
        continue
      }

      const codes = listErrorCodes(response)

      if (codes.length > 0) {
        response.description = codes.join(', ')
      }
    }
  }
}

export function makeReadable(document: object): JsonObject {
  const readable: unknown = structuredClone(document)

  if (!isJsonObject(readable)) {
    throw new Error('make the OpenAPI document readable: it is not an object')
  }

  dropSafeIntegerBounds(readable)
  dropLooseQueryRules(readable)
  describeErrorResponses(readable)

  return readable
}
