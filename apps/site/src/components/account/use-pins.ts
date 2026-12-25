import { MAX_PINNED_PLAYERS } from '@brawltome/contracts/limits'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { pinAccountPlayer, reorderAccountPins, unpinAccountPlayer } from '../../server/account'
import { railAccount } from '../rail/use-rail-account'
import type { PinnedPlayerRow, PinWriteAnswer } from './account-model'
import type { PinChoice } from './pin-choices'
import { arrivingRow } from './pin-choices'
import { isStaleSnapshot, movePin, orderRows } from './pin-order'

type PinsFromPage = { pins: PinnedPlayerRow[]; pinOrder: number[] }
type Change = { order: number[]; arriving?: PinnedPlayerRow; send: () => Promise<PinWriteAnswer> }

const failed: PinWriteAnswer = { kind: 'failed' }

// a change shows the moment it is pressed. the api gets the changes one after the other, and once the last one
// is answered the page reads the pins again, which undoes what the api refused
export function usePins(page: PinsFromPage, verifiedId: number | null) {
  const router = useRouter()
  const [pins, setPins] = useState(page.pins)
  const [pinOrder, setPinOrder] = useState(page.pinOrder)
  const [hasFailed, setHasFailed] = useState(false)
  const savedOrder = useRef<number[] | null>(null)
  const openWrites = useRef(0)
  const lastWrite = useRef<Promise<void>>(Promise.resolve())

  // a reload of the page, after a sign-in elsewhere or a finished verification, brings new pins. a verification poll
  // that started before a save can land after it, so a load that doesn't show the saves yet is skipped
  useEffect(() => {
    if (openWrites.current > 0) {
      return
    }

    const isStale = isStaleSnapshot(savedOrder.current, page.pinOrder)

    savedOrder.current = null

    if (isStale) {
      return
    }

    setPins(page.pins)
    setPinOrder(page.pinOrder)
  }, [page.pins, page.pinOrder])

  async function send(change: Change) {
    const answer = await change.send().catch(() => failed)

    openWrites.current -= 1
    void railAccount.followPinWrite(answer)

    if (answer.kind === 'failed') {
      setHasFailed(true)
    }

    // a refused change leaves the last order the api did take, which the reload then shows again
    savedOrder.current = answer.kind === 'saved' ? answer.pinOrder : null

    if (openWrites.current === 0) {
      await router.invalidate()
    }
  }

  function apply(change: Change) {
    const { order, arriving } = change

    setHasFailed(false)
    setPinOrder(order)
    setPins((current) => orderRows(arriving ? [...current, arriving] : current, order))
    openWrites.current += 1
    lastWrite.current = lastWrite.current.then(() => send(change))
  }

  function move(brawlhallaId: number, step: -1 | 1) {
    const order = movePin(pinOrder, verifiedId, brawlhallaId, step)

    if (order) {
      apply({ order, send: () => reorderAccountPins({ data: order }) })
    }
  }

  function unpin(brawlhallaId: number) {
    const order = pinOrder.filter((pinnedId) => pinnedId !== brawlhallaId)

    apply({ order, send: () => unpinAccountPlayer({ data: brawlhallaId }) })
  }

  function pin(choice: PinChoice) {
    const order = [...pinOrder, choice.brawlhallaId]

    apply({ order, arriving: arrivingRow(choice), send: () => pinAccountPlayer({ data: choice.brawlhallaId }) })
  }

  // the linked player doesn't count, the api leaves it out too
  const countedPins = pinOrder.filter((pinnedId) => pinnedId !== verifiedId)
  const isFull = countedPins.length >= MAX_PINNED_PLAYERS

  return { pins, pinnedIds: new Set(pinOrder), isFull, hasFailed, move, unpin, pin }
}
