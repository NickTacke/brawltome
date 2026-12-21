import { createFileRoute } from '@tanstack/react-router'
import { serveMatchTimeline } from '../server/replay-data'
import { currentSession } from '../server/session-cookie'

// the replay viewer's timeline goes through the site like the replay file, so the visitor's session decides who sees it
export const Route = createFileRoute('/match/$id/timeline/$build/$version')({
  server: {
    handlers: {
      GET: ({ params }) => serveMatchTimeline(params.id, params.build, params.version, currentSession().token),
    },
  },
})
