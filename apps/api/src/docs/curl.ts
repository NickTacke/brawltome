import type { Endpoint, Parameter } from './openapi'

export function renderCurl(endpoint: Endpoint, baseUrl: string): string {
  const request = `curl ${endpoint.method === 'GET' ? '' : `-X ${endpoint.method} `}${renderUrl(endpoint, baseUrl)}`
  const options = ['-H "Authorization: Bearer $BRAWLTOME_KEY"']
  const body = endpoint.operation.requestBody?.content
  const isCompressed = endpoint.operation.responses['200']?.headers?.['content-encoding'] !== undefined

  if (isCompressed) {
    options.push('--compressed')
  }

  if (body?.['multipart/form-data']) {
    options.push('-F file=@match.replay')
  }

  if (body?.['application/json']) {
    options.push('-H "Content-Type: application/json"', `-d '${readJsonExample(endpoint)}'`)
  }

  return [request, ...options].join(' \\\n  ')
}

function renderUrl(endpoint: Endpoint, baseUrl: string): string {
  const path = endpoint.path.replaceAll(/\{(\w+)\}/g, (_, name: string) => `$${name.toUpperCase()}`)
  const query = renderQuery(endpoint)

  if (query === '') {
    return `${baseUrl}${path}`
  }

  // double quotes, so the shell still fills in the path's variables
  return `"${baseUrl}${path}?${query}"`
}

function renderQuery({ operation }: Endpoint): string {
  const parameters = (operation.parameters ?? []).filter((parameter) => parameter.in === 'query')
  const query = new URLSearchParams()

  for (const parameter of parameters) {
    const example = readQueryExample(parameter, operation.operationId)

    if (example !== undefined) {
      query.append(parameter.name, example)
    }
  }

  // a comma and a colon need no encoding in a query, and a list or a time reads better with them
  return query.toString().replaceAll('%2C', ',').replaceAll('%3A', ':')
}

function readQueryExample(parameter: Parameter, operationId: string): string | undefined {
  // oRPC writes a zod example into the schema; a route's own spec can put one on the parameter
  const example = parameter.example ?? parameter.schema.examples?.[0]

  if (example === undefined && parameter.required) {
    throw new Error(`render the docs: the query parameter ${parameter.name} of ${operationId} has no example`)
  }

  // the document doesn't say how the API reads a list or an object, so the example is the text in the address
  if (typeof example === 'object') {
    throw new Error(`render the docs: the example of ${parameter.name} of ${operationId} has to be text or a number`)
  }

  return example === undefined ? undefined : String(example)
}

function readJsonExample({ operation }: Endpoint): string {
  const example = operation.requestBody?.content['application/json']?.example

  if (example === undefined) {
    throw new Error(`render the docs: the JSON body of ${operation.operationId} has no example`)
  }

  return JSON.stringify(example)
}
