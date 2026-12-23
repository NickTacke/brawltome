import { MAX_PINNED_PLAYERS } from '@brawltome/contracts'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { pinAccountPlayer, reorderAccountPins, unpinAccountPlayer } from '../../server/account'
import { railAccount } from '../rail/use-rail-account'
import type { PinnedPlayerRow, PinWriteAnswer } from './account-model'
import { isStaleSnapshot, movePin, orderRows } from './pin-order'

type PinsFromPage = { pins: PinnedPlayerRow[]; pinOrder: number[] }

const failed: PinWriteAnswer = { kind: 'failed' }

// changes one write at a time, and only once the api has taken it
export function usePins(page: PinsFromPage, verifiedId: number | null) {
  const router = useRouter()
  const [pins, setPins] = useState(page.pins)
  const [pinOrder, setPinOrder] = useState(page.pinOrder)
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

  function keep(answer: PinWriteAnswer) {
    if (answer.kind === 'failed') {
      setHasFailed(true)
    }

    if (answer.kind === 'saved') {
      savedOrder.current = answer.pinOrder
      setPinOrder(answer.pinOrder)
      setPins((current) => orderRows(current, answer.pinOrder))
    }
  }

  async function write(brawlhallaId: number, send: () => Promise<PinWriteAnswer>) {
    setBusyId(brawlhallaId)
    setHasFailed(false)

    const answer = await send().catch(() => failed)

    void railAccount.followPinWrite(answer)
    keep(answer)

    // a new pin has no row until the page has read its player, so the write stays busy until that reload is in
    if (answer.kind !== 'failed') {
      await router.invalidate()
    }

    setBusyId(null)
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

  const isFull = pinOrder.length >= MAX_PINNED_PLAYERS

  return { pins, pinnedIds: new Set(pinOrder), isFull, isBusy: busyId !== null, hasFailed, move, unpin, pin }
}
