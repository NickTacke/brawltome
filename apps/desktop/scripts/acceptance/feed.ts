// stands in for github.com on this computer, so an installed app finds the release under test in its update feed:
// bun feed.ts <folder to serve> <certificate.pem> <key.pem> <request log>

import { appendFileSync } from 'node:fs'
import path from 'node:path'

const [folder, certificatePath, keyPath, requestLogPath] = Bun.argv.slice(2)

if (!folder || !certificatePath || !keyPath || !requestLogPath) {
  throw new Error('usage: feed.ts <folder to serve> <certificate.pem> <key.pem> <request log>')
}

Bun.serve({
  hostname: '127.0.0.1',
  port: 443,
  tls: { cert: Bun.file(certificatePath), key: Bun.file(keyPath) },
  async fetch(request) {
    // the URL is already normalised, so the path can't leave the folder
    const { pathname } = new URL(request.url)
    const file = Bun.file(path.join(folder, pathname))
    const status = (await file.exists()) ? 200 : 404

    appendFileSync(requestLogPath, `${new Date().toISOString()} ${status} ${pathname}\n`)

    return status === 200 ? new Response(file) : new Response(null, { status })
  },
})
