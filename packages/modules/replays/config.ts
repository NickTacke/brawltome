type Env = Record<string, string | undefined>

export type ReplaysConfig = {
  operatorAccountIds: string[]
  // replays and match pages for everyone; until then operators only (the pages are designed locally first)
  isOpen: boolean
}

const accountIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function readReplaysConfig(env: Env): ReplaysConfig {
  return {
    operatorAccountIds: readOperators(env.REPLAY_OPERATOR_ACCOUNTS),
    isOpen: env.REPLAYS_OPEN === 'true',
  }
}

function readOperators(value: string | undefined): string[] {
  const ids = (value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0)

  for (const id of ids) {
    if (!accountIdPattern.test(id)) {
      throw new Error(`REPLAY_OPERATOR_ACCOUNTS holds something that isn't an account id: ${id}`)
    }
  }

  return ids
}
