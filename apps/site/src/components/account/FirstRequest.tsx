// what a key is for, shown while the account has none: the call that sends a replay, as the api's reference has it
export function FirstRequest() {
  return (
    <pre className="overflow-x-auto py-1 font-mono text-sm leading-relaxed text-soft">
      <span className="text-strong">curl</span> https://api.brawltome.app/v1/replay-api/parses \{'\n'}
      {'  '}-H <span className="text-strong">"Authorization: Bearer bt_…"</span> \{'\n'}
      {'  '}-F file=@match.replay
    </pre>
  )
}
