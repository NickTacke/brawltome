import { isHeadingFor } from './film-place'
import type { FilmPart } from './films'

// the part of the board the film is open for
export type Shown = FilmPart & {
  slot: number
  // the button that was pointed at, focused or tapped
  mark: HTMLElement
  // how it was opened, which decides what closes it
  by: 'pointer' | 'key' | 'tap'
}

// long enough that a pointer on its way somewhere else opens nothing
const openAfterMs = 90
// the way from one part to the next is crossed within this
const closeAfterMs = 180
// how long the pointer rests on a part it crossed on its way to the film before that part is meant
const restMs = 110
// how long the film stays once a pointer that was heading for it has stopped
const closeWhenAimedAfterMs = 320

type Point = { x: number; y: number }

export type FilmControl = {
  enter: (shown: Shown) => void
  leave: () => void
  // the pointer is in the film, which keeps it open
  hold: () => void
  // a tap opens it, and a tap on the same part closes it
  toggle: (shown: Shown) => void
  close: () => void
  // the pointer moved over the board
  moved: (point: Point) => void
  // the page moved under the floating film, which then belongs somewhere else. one the keyboard opened stays with its
  // part, as walking to a part scrolls the page by itself
  scrolled: () => void
}

function isSame(left: Shown | null, right: Shown): boolean {
  return left?.slot === right.slot && left.topic === right.topic && left.at === right.at
}

// whether the pointer's last move leads into the film
function createAim(panelBox: () => DOMRect | null) {
  let before: Point | null = null
  let now: Point | null = null

  return {
    moved: (point: Point) => {
      before = now
      now = point
    },
    isAtPanel: () => {
      const box = panelBox()

      return box !== null && before !== null && now !== null && isHeadingFor(box, before, now)
    },
  }
}

// what waits while the pointer heads for the film: another part it crossed, or the closing
type Held = { run: () => void; afterMs: number; isClosing: boolean }

// when the one film opens, moves on and goes. once open it follows the pointer to the next part at once. a
// pointer on its way into the film crosses parts and gaps without changing anything, until it rests on one
export function createFilmControl(
  onChange: (shown: Shown | null) => void,
  panelBox: () => DOMRect | null,
): FilmControl {
  let timer: ReturnType<typeof setTimeout> | undefined
  let open: Shown | null = null
  let held: Held | null = null
  const aim = createAim(panelBox)

  const settle = () => {
    clearTimeout(timer)
    held = null
  }

  const show = (shown: Shown | null) => {
    settle()
    open = shown
    onChange(shown)
  }

  const close = () => (open ? show(null) : settle())

  const hold = (next: Held) => {
    settle()
    held = next
    timer = setTimeout(next.run, next.afterMs)
  }

  const enter = (shown: Shown) => {
    settle()

    if (isSame(open, shown)) {
      return
    }

    if (open === null) {
      timer = setTimeout(() => show(shown), shown.by === 'key' ? 0 : openAfterMs)

      return
    }

    if (aim.isAtPanel()) {
      hold({ run: () => show(shown), afterMs: restMs, isClosing: false })

      return
    }

    show(shown)
  }

  const leave = () => {
    settle()

    // what a tap opened stays until the next tap
    if (open === null || open.by === 'tap') {
      return
    }

    if (aim.isAtPanel()) {
      hold({ run: close, afterMs: closeWhenAimedAfterMs, isClosing: true })

      return
    }

    timer = setTimeout(close, closeAfterMs)
  }

  const moved = (point: Point) => {
    aim.moved(point)

    if (held === null) {
      return
    }

    if (aim.isAtPanel()) {
      hold(held)

      return
    }

    // the pointer turned away from the film, so the part under it is meant
    if (!held.isClosing) {
      held.run()
    }
  }

  return {
    enter,
    leave,
    hold: settle,
    toggle: (shown) => show(isSame(open, shown) ? null : shown),
    close,
    moved,
    scrolled: () => {
      if (open && open.by !== 'key') {
        close()
      }
    },
  }
}
