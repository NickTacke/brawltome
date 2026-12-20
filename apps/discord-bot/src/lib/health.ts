// the status a health endpoint answered with, or undefined when the body isn't a health answer
export function healthStatusOf(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || !('status' in body)) {
    return undefined
  }

  return body.status
}
