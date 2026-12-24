// the game's own thread, so a slow step never holds up the page
import { openGame, urlFiles } from '@brawltome/game-core'
import { createAnswering } from './answering'
import type { Ask } from './messages'

const answer = createAnswering({
  open: (gameUrl) => openGame(urlFiles(gameUrl)),
  say: (answered) => self.postMessage(answered),
})

self.addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  void answer(data)
})
