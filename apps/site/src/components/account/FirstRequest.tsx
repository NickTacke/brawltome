const address = 'https://api.brawltome.app/v1/replay-api/parses'
const placeholderKey = 'bt_…'

// the call as one text, for the clipboard
export function requestText(key: string): string {
  return `curl ${address} \\\n  -H "Authorization: Bearer ${key}" \\\n  -F file=@match.replay`
}

// what a key is for: the call that sends a replay, as the api's reference has it. a key made a moment ago stands
// in it whole, so the call can be tried as it is
export function FirstRequest({ secret = placeholderKey }: { secret?: string }) {
  return (
    <pre className="overflow-x-auto py-1 font-mono text-sm leading-relaxed text-soft">
      <span className="text-strong">curl</span> {address} \{'\n'}
      {'  '}-H <span className="text-strong">"Authorization: Bearer {secret}"</span> \{'\n'}
      {'  '}-F file=@match.replay
    </pre>
  )
}
