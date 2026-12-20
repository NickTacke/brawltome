import type { MatchUsage } from './app-status'
import { percentText, requestText } from './usage-format'

// read from Windows' totals at the match's start and end
export function MatchUsageLine({ usage }: { usage: MatchUsage }) {
  return (
    <p className="usage">
      Last match<span className="dot">·</span>
      {percentText(usage.cpuPercent)} CPU<span className="dot">·</span>
      {usage.ramMb} MB<span className="dot">·</span>
      {requestText(usage.requestCount)}
    </p>
  )
}
