import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { pinAccountPlayer, reorderAccountPins, unpinAccountPlayer } from '../../server/account'
import { railAccount } from '../rail/use-rail-account'
import type { PinnedPlayerRow, PinWriteAnswer } from './account-model'
import { isStaleSnapshot, movePin, orderRows } from './pin-order'

type PinsFromPage = { pins: PinnedPlayerRow[]; pinOrder: number[]; suggestions: PinnedPlayerRow[] }

const failed: PinWriteAnswer = { kind: 'failed' }

// changes one write at a time, and only once the api has taken it
export function usePins(page: PinsFromPage, verifiedId: number | null) {
  const router = useRouter()
  const [pins, setPins] = useState(page.pins)
  const [pinOrder, setPinOrder] = useState(page.pinOrder)
  // kept from the first load: a reload after the first pin brings none, and the rest should stay to be pinned too
  const [suggestions] = useState(page.suggestions)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  const savedOrder = useRef<number[] | null>(null)

  // a reload of the page, after a sign-in elsewhere or a finished verification, brings new pins. a verification poll
  // that started before a save can land after it, so one load that doesn't show the save yet is skipped
  useEffect(() => {
    const isStale = isStaleSnapshot(savedOrder.current, page.pinOrder)

    savedOrder.current = null

    if (isStale) {
      return
    }

    setPins(page.pins)
    setPinOrder(page.pinOrder)
  }, [page.pins, page.pinOrder])

  async function write(brawlhallaId: number, send: () => Promise<PinWriteAnswer>) {
    setBusyId(brawlhallaId)
    setHasFailed(false)

    const answer = await send().catch(() => failed)

    setBusyId(null)
    void railAccount.followPinWrite(answer)

    if (answer.kind === 'signedOut') {
      await router.invalidate()

      return
    }

    if (answer.kind === 'failed') {
      setHasFailed(true)

      return
    }

    savedOrder.current = answer.pinOrder
    setPinOrder(answer.pinOrder)
    // a row pinned from the suggestions shows with the facts it came with, the reload brings them again
    setPins((current) => orderRows([...current, ...suggestions], answer.pinOrder))
    await router.invalidate()
  }

  function move(brawlhallaId: number, step: -1 | 1) {
    const newOrder = movePin(pinOrder, verifiedId, brawlhallaId, step)

    if (newOrder) {
      void write(brawlhallaId, () => reorderAccountPins({ data: newOrder }))
    }
  }

  function unpin(brawlhallaId: number) {
    void write(brawlhallaId, () => unpinAccountPlayer({ data: brawlhallaId }))
  }

  function pin(brawlhallaId: number) {
    void write(brawlhallaId, () => pinAccountPlayer({ data: brawlhallaId }))
  }

  const pinnedIds = new Set(pins.map(({ brawlhallaId }) => brawlhallaId))
  const openSuggestions = suggestions.filter(({ brawlhallaId }) => !pinnedIds.has(brawlhallaId))

  return { pins, suggestions: openSuggestions, isBusy: busyId !== null, hasFailed, move, unpin, pin }
}
