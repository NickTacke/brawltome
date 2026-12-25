// apart from the planners, so telemetry gets the names without loading the worker
export const plannerNames = [
  'interactive-admissions',
  'primary-monitoring',
  'discovery',
  'player-name-verification',
  'freshness',
  'ranked-coverage',
  'leaderboard-schedules',
  'hourly-games',
  'ladder-days',
  'operation-retention',
  'refresh-effects',
] as const

export type PlannerName = (typeof plannerNames)[number]
