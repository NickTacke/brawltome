// nothing reads or writes these tables since the ranked pulse was deleted, and both are empty. dropping their foreign
// keys briefly locks players.ranked_profiles too, hence the short lock timeout. one statement locks both tables first,
// so the profiles are locked last
const sql = `SET LOCAL lock_timeout = '5s';

DROP TABLE players.ranked_v1_pulse_state, players.ranked_v1_fixed_team_pulses;`

export const dropRankedPulseTables = {
  identity: 'players/0024',
  predecessor: 'players/0023',
  checksum: 'a2bfc46d73865ee94ea737117ce85e07a3eb6a312eb1758d34d0d10fea6dc52c',
  sql,
} as const
