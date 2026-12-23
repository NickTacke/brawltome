import type { Endpoint } from './openapi'

export function renderCurl(endpoint: Endpoint, baseUrl: string): string {
  const url = `${baseUrl}${endpoint.path.replaceAll(/\{(\w+)\}/g, (_, name: string) => `$${name.toUpperCase()}`)}`
  const request = `curl ${endpoint.method === 'GET' ? '' : `-X ${endpoint.method} `}${url}`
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

function readJsonExample({ operation }: Endpoint): string {
  const example = operation.requestBody?.content['application/json']?.example

  if (example === undefined) {
    throw new Error(`render the docs: the JSON body of ${operation.operationId} has no example`)
  }

  return JSON.stringify(example)
}
