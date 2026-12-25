import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ComboSummary, Opponent, StringSoFar } from '../src'
import { GamePlayer, loadCombos, OPPONENTS } from '../src'

// ?free is free play. ?times=4 shows every combo four times. ?game=<address> is where the game files are
const params = new URLSearchParams(window.location.search)
const gameUrl = params.get('game') ?? 'http://127.0.0.1:3311/'
const times = Number(params.get('times') ?? 1)

const onError = (error: Error) => {
  document.querySelector('#error')?.append(`${error.message}. `)
}

function Combos({ combos }: { combos: ComboSummary[] }) {
  const copies = Array.from({ length: times }, (_, copy) => combos.map(({ id }) => ({ id, key: `${id} ${copy}` })))

  return (
    <div className="players">
      {copies.flat().map(({ id, key }) => (
        <GamePlayer key={key} gameUrl={gameUrl} combo={id} onError={onError} />
      ))}
    </div>
  )
}

function FreePlay() {
  const [weapon, setWeapon] = useState('Sword')
  const [damage, setDamage] = useState(0)
  const [opponent, setOpponent] = useState<Opponent>('stands')
  const [string, setString] = useState<StringSoFar | null>(null)
  const moves = string?.hits.map(({ move, isTrue, freeSteps }) => (isTrue ? move : `${move} (${freeSteps} free)`)) ?? []

  return (
    <GamePlayer
      gameUrl={gameUrl}
      weapon={weapon}
      damage={damage}
      opponent={opponent}
      onString={setString}
      onError={onError}
    >
      <div className="settings">
        {['Sword', 'Hammer'].map((one) => (
          <button key={one} type="button" aria-pressed={one === weapon} onClick={() => setWeapon(one)}>
            {one}
          </button>
        ))}
        {OPPONENTS.map((one) => (
          <button key={one} type="button" aria-pressed={one === opponent} onClick={() => setOpponent(one)}>
            {one}
          </button>
        ))}
        {[0, 60, 120].map((one) => (
          <button key={one} type="button" aria-pressed={one === damage} onClick={() => setDamage(one)}>
            {one}%
          </button>
        ))}
      </div>
      <p id="string">{moves.join(' → ')}</p>
    </GamePlayer>
  )
}

const root = document.querySelector('#root')

if (!root) {
  throw new Error('the page has no root')
}

const page = params.has('free') ? <FreePlay /> : <Combos combos={await loadCombos(gameUrl)} />

createRoot(root).render(page)
