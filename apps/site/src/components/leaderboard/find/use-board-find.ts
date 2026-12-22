import { useEffect, useState } from 'react'
import type { FoundRow } from '../../../server/board-find'
import { findOnBoard } from '../../../server/board-find'
import type { BoardMode, BoardRegion } from '../../home/home-filters'

export type FindBoard = { mode: BoardMode; region: BoardRegion }
export type FindAnswer = { status: 'idle' | 'searching' | 'done' | 'failed'; rows: FoundRow[] }

const debounceMs = 200
const idleAnswer: FindAnswer = { status: 'idle', rows: [] }

type Shown = { asked: string; answer: FindAnswer }

// the last rows stay up while the next ones load, so they don't flicker on every key
function answerWhileSearching(text: string, current: FindAnswer): FindAnswer {
  return text === '' ? idleAnswer : { status: 'searching', rows: current.rows }
}

// asks a moment after typing stops, and only keeps the answer for the latest text
export function useBoardFind({ mode, region }: FindBoard, typed: string): FindAnswer {
  const text = typed.trim()
  const asked = `${mode} ${region} ${text}`
  const [shown, setShown] = useState<Shown>({ asked, answer: idleAnswer })

  if (shown.asked !== asked) {
    setShown({ asked, answer: answerWhileSearching(text, shown.answer) })
  }

  useEffect(() => {
    if (text === '') {
      return
    }

    let isStale = false

    async function run() {
      const answer = await findOnBoard({ data: { mode, region, text } }).then(
        (rows): FindAnswer => ({ status: 'done', rows }),
        (): FindAnswer => ({ status: 'failed', rows: [] }),
      )

      if (!isStale) {
        setShown({ asked, answer })
      }
    }

    const timer = setTimeout(() => void run(), debounceMs)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [asked, mode, region, text])

  return shown.answer
}
