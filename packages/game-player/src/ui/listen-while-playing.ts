import type { Keys } from '../input/buttons'
import { isTextField, isTyped } from '../input/text-fields'
import type { Player } from '../player/player'

type ListenOptions = {
  // another one after its combo changed
  player: () => Pick<Player, 'leave' | 'startOver'> | null
  keys: () => Keys
  // whether a click was on the player or on the page's own controls for it
  isOwn: (event: Event) => boolean
}

// typing in a field or choosing from a list goes on after the click
const keepsFocus = (element: Element | null) => isTextField(element) || element instanceof HTMLSelectElement

// escape or a click elsewhere gives the keys back to the page. r starts over, unless it is one of the player's own keys
export function listenWhilePlaying({ player, keys, isOwn }: ListenOptions): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (event.code === 'Escape') {
      player()?.leave()
    }

    const isPlain = !event.repeat && !event.metaKey && !event.ctrlKey && !isTyped(event)

    if (event.code === 'KeyR' && isPlain && !Object.values(keys()).includes(event.code)) {
      player()?.startOver()
    }
  }

  const onPointer = (event: PointerEvent) => {
    if (!isOwn(event)) {
      player()?.leave()
    }
  }

  // a control that was clicked would light up as focused at the next key, which is for the game
  const onClick = (event: MouseEvent) => {
    const { activeElement } = document
    const isByPointer = event.detail > 0

    if (isByPointer && isOwn(event) && activeElement instanceof HTMLElement && !keepsFocus(activeElement)) {
      activeElement.blur()
    }
  }

  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', onPointer)
  window.addEventListener('click', onClick)

  return () => {
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('pointerdown', onPointer)
    window.removeEventListener('click', onClick)
  }
}
