// infra/app/web-server.cjs sets this on SIGTERM; it runs outside the Next.js bundle, so a global symbol is the only
// way to reach the route handlers
const drainingKey = Symbol.for('brawltome.web.draining')

export function isDraining(): boolean {
  return (globalThis as Record<symbol, unknown>)[drainingKey] === true
}
