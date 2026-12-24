import { Link } from '@tanstack/react-router'
import type { GuildStanding } from '../../server/guild-board'
import { SectionHeader, viewAllStyle } from './SectionHeader'
import { TopGuildRow, TopGuildsHead } from './TopGuildRow'
import { TopTable, TopTableMessage } from './TopTable'

function TableBody({ guilds }: { guilds: GuildStanding[] | null }) {
  if (guilds === null) {
    return <TopTableMessage text="The guild ranking couldn't be loaded" />
  }

  if (guilds.length === 0) {
    return <TopTableMessage text="No ranked guilds yet" />
  }

  return guilds.map((standing) => <TopGuildRow key={standing.guild.id} standing={standing} />)
}

// null when the ranking couldn't be read
export function TopGuilds({ guilds }: { guilds: GuildStanding[] | null }) {
  const viewAll = (
    <Link to="/leaderboard/guilds" className={viewAllStyle}>
      View all
    </Link>
  )

  return (
    <section className="min-w-0 border-t border-line/50 pt-8 xl:border-t-0 xl:pt-0">
      <SectionHeader title="Top guilds" action={viewAll} />
      <TopTable head={<TopGuildsHead />}>
        <TableBody guilds={guilds} />
      </TopTable>
    </section>
  )
}
