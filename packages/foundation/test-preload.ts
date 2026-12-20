import { ensureServerRoles } from './testing'

// production creates these roles before any migration, so every test file migrates against the same server
if (process.env.DATABASE_URL) {
  await ensureServerRoles()
}
