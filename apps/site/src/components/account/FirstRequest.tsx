import { statLabel } from '../player/player-styles'

// what a key is for, shown while the account has none: the call that sends a replay
export function FirstRequest() {
  return (
    <div className="xl:mx-12">
      <h3 className={`flex h-11 items-center ${statLabel}`}>Send a replay</h3>
      <pre className="mt-3 overflow-x-auto font-mono text-sm leading-relaxed text-soft">
        <span className="text-strong">curl</span> https://api.brawltome.app/v1/replay-api/parses \{'\n'}
        {'  '}-H <span className="text-strong">"Authorization: Bearer bt_…"</span> \{'\n'}
        {'  '}-F file=@match.replay
      </pre>
    </div>
  )
}
