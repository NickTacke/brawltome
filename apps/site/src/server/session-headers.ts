export type SessionHeaders = { headers?: { 'x-visitor-session': string } }

// what tells the api which visitor a call is made for
export function sessionHeaders(sessionToken: string | undefined): SessionHeaders {
  return sessionToken ? { headers: { 'x-visitor-session': sessionToken } } : {}
}
