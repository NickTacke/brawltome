import type { LeaderboardEntry } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import { fixEncoding } from '../../../lib'
import { entryPlayers } from '../../home/entry-players'
import { aboveRowLinkStyle } from '../../table-styles'
import { distinctGuilds } from '../board-row'

export function GuildLinks({ entry }: { entry: LeaderboardEntry }) {
  return distinctGuilds(entryPlayers(entry)).map(({ id, name }, index) => (
    <span key={id}>
      {index > 0 && ' & '}
      <Link
        to="/guild/$id"
        params={{ id: String(id) }}
        preload={false}
        title={fixEncoding(name)}
        className={`transition-colors hover:text-primary ${aboveRowLinkStyle}`}
      >
        {fixEncoding(name)}
      </Link>
    </span>
  ))
}
