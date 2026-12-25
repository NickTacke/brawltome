import type { Moment } from '@brawltome/game-core'

export const isAnyoneOut = ({ players }: Moment) => !players[1].isInPlay || !players[2].isInPlay
