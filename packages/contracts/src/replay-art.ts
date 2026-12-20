// the states a match's art export goes through. the match page and the replay api report the same ones, so this
// list is the only place they are written down and neither can drift from the art_state column

export const replayArtStates = ['none', 'queued', 'ready', 'failed'] as const

export type ReplayArtState = (typeof replayArtStates)[number]
