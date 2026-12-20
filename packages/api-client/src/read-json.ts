import { unexpectedResponse } from './errors'

export async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T
  } catch {
    throw unexpectedResponse(response, `The API answered ${response.status} with a body that isn't JSON`)
  }
}
