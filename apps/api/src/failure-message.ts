// the telemetry logger keeps only an error's kind, so callers send the message, which says what failed for whom, as
// a `failure` attribute; attributes pass the logger's redaction and length cap
export function failureMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown failure'
}
