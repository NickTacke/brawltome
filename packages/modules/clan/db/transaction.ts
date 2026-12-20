import type { Database } from '@brawltome/foundation'

export type Transaction = Parameters<Parameters<Database['db']['transaction']>[0]>[0]
