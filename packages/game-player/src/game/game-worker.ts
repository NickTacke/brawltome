// the game's own thread. it steps when the page asks, and may wait for a missing piece without holding up the page
import { openGame, webFiles } from '@brawltome/game-core'
import { createAnswering } from './answering'
import type { Ask } from './messages'

const answer = createAnswering({
  open: (gameUrl) => openGame(webFiles(gameUrl), { isEarly: true }),
  say: (answered) => self.postMessage(answered),
})

self.addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  void answer(data)
})
