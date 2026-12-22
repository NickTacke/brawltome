import { createFileRoute, redirect } from '@tanstack/react-router'
import { parseGuildBoardSearch } from '../components/guilds/guild-board-search'

// the guild ranking moved under the leaderboards; old links and bookmarks still land on it
export const Route = createFileRoute('/guilds')({
  validateSearch: parseGuildBoardSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/leaderboard/guilds', search, statusCode: 301 })
  },
})
