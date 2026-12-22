import { useEffect, useState } from 'react'

// asks one board for a text. a new function is a new board, so it has to stay the same between renders
export type FindOnBoard<Row> = (text: string) => Promise<Row[]>

export type FindAnswer<Row> = { status: 'idle' | 'searching' | 'done' | 'failed'; rows: Row[] }

const debounceMs = 200

type Shown<Row> = { text: string; find: FindOnBoard<Row>; answer: FindAnswer<Row> }

// the last rows stay up while the next ones load, so they don't flicker on every key
function answerWhileSearching<Row>(text: string, current: FindAnswer<Row>): FindAnswer<Row> {
  return text === '' ? { status: 'idle', rows: [] } : { status: 'searching', rows: current.rows }
}

// asks a moment after typing stops, and only keeps the answer for the latest text
export function useBoardFind<Row>(find: FindOnBoard<Row>, typed: string): FindAnswer<Row> {
  const text = typed.trim()
  const [shown, setShown] = useState<Shown<Row>>({ text, find, answer: { status: 'idle', rows: [] } })

  if (shown.text !== text || shown.find !== find) {
    setShown({ text, find, answer: answerWhileSearching(text, shown.answer) })
  }

  useEffect(() => {
    if (text === '') {
      return
    }

    let isStale = false

    async function run() {
      const answer = await find(text).then(
        (rows): FindAnswer<Row> => ({ status: 'done', rows }),
        (): FindAnswer<Row> => ({ status: 'failed', rows: [] }),
      )

      if (!isStale) {
        setShown({ text, find, answer })
      }
    }

    const timer = setTimeout(() => void run(), debounceMs)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [find, text])

  return shown.answer
}
