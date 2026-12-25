import type { KeyboardEvent } from 'react'
import { useMemo, useRef, useState } from 'react'
import type { StoryMoment } from '../match-story'
import type { MatchOptions } from './match-options'
import { inReadingOrder, menuSectionsOf } from './menu-sections'
import type { SearchOption } from './search-option'
import { hasToken, toggled, withoutGroup } from './search-option'

type Search = {
  options: MatchOptions
  moments: StoryMoment[]
  picks: SearchOption[]
  onPicks: (picks: SearchOption[]) => void
}

// the field's text, the menu under it and the option the keys are on
export function useSearchMenu({ options, moments, picks, onPicks }: Search) {
  const [isOpen, setIsOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const sections = useMemo(() => menuSectionsOf(options, moments, picks, typed), [options, moments, picks, typed])
  const inOrder = useMemo(() => inReadingOrder(sections), [sections])
  const isTyping = typed.trim() !== ''
  const activeIndex = inOrder.findIndex(({ key }) => key === activeKey)
  // with something typed, enter takes the first
  const active = inOrder[activeIndex] ?? (isTyping ? inOrder[0] : undefined)

  const open = () => setIsOpen(true)

  const close = () => {
    setIsOpen(false)
    setTyped('')
    setActiveKey(null)
  }

  // the page's own keys work again right after
  const leave = () => {
    close()
    inputRef.current?.blur()
  }

  const type = (text: string) => {
    setTyped(text)
    setActiveKey(null)
    setIsOpen(true)
  }

  const pick = (option: SearchOption) => {
    onPicks(toggled(picks, option))

    // a weapon opens its moves
    if (isTyping || option.key !== option.weapon) {
      leave()
    }
  }

  const move = (by: -1 | 1) => {
    const beforeFirst = by === 1 ? -1 : 0
    const from = active ? inOrder.indexOf(active) : beforeFirst
    const next = inOrder.at((from + by) % Math.max(inOrder.length, 1))

    setIsOpen(true)
    setActiveKey(next?.key ?? null)
  }

  const dropLast = () => {
    const last = picks.findLast(hasToken)

    if (last) {
      onPicks(withoutGroup(picks, last.group))
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault()

        return move(event.key === 'ArrowDown' ? 1 : -1)
      }

      case 'Enter': {
        return active ? pick(active) : undefined
      }

      case 'Backspace': {
        return typed === '' ? dropLast() : undefined
      }

      case 'Escape': {
        event.stopPropagation()

        if (typed === '') {
          return leave()
        }

        // the sheet stays open too
        event.preventDefault()

        return type('')
      }
    }
  }

  return {
    inputRef,
    isOpen,
    open,
    // for its key, from anywhere on the page
    enter: () => {
      open()
      inputRef.current?.focus()
    },
    close,
    typed,
    type,
    sections,
    active,
    setActive: (option: SearchOption) => setActiveKey(option.key),
    pick,
    onKeyDown,
  }
}

export type SearchMenuState = ReturnType<typeof useSearchMenu>
