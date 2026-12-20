export function healthStatusOf(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || !('status' in body)) {
    return undefined
  }

  return body.status
}
