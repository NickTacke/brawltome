import { unexpectedResponse } from './errors'

// a failure to read the body (an abort or a timeout included) passes through; only a body that isn't JSON is the API's
export async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text()

  try {
    return JSON.parse(text) as T
  } catch {
    throw unexpectedResponse(response, `The API answered ${response.status} with a body that isn't JSON`)
  }
}
