import { replayApiModule } from '../index'

// replay-api's own tables without replays, which only its procedures need; enough to test those tables alone
export const replayApiTablesOnly = { ...replayApiModule, dependsOn: [] }
