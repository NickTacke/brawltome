import { ensureServerRoles } from '../testing'

// CI runs this before the test shards, so every file migrates against a server that has the production roles
await ensureServerRoles()
