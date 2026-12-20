import type { ActorAdmission } from '@brawltome/request-admission'
import type { Telemetry } from '@brawltome/telemetry'

export type ProfileViewContext = {
  telemetry: Telemetry
  requestAdmission: ActorAdmission
  profileViews: { recordView(brawlhallaId: number): Promise<void> }
  clientIp: string
  isBot: boolean
}

function recordTelemetry(record: () => void): void {
  try {
    record()
  } catch {
    return
  }
}

// counts a profile view for background refresh demand. bots aren't demand, and each visitor has a view budget (no
// challenge: over it the view is simply not counted); failures never reach the visitor
export async function recordProfileView(ctx: ProfileViewContext, brawlhallaId: number): Promise<{ recorded: boolean }> {
  if (ctx.isBot) {
    return { recorded: false }
  }

  try {
    const admission = await ctx.requestAdmission.admitActorOnce({ kind: 'profile-view', ip: ctx.clientIp })

    if (admission.outcome !== 'admitted') {
      return { recorded: false }
    }

    await ctx.profileViews.recordView(brawlhallaId)

    return { recorded: true }
  } catch (error) {
    recordTelemetry(() => ctx.telemetry.logger.error('player.view.record_failed', error))

    return { recorded: false }
  }
}
