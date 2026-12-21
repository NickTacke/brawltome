import type { ReactNode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { firstAnswersId, inspectorElementId, playerElementId } from './element'
import type { FirstAnswers } from './Inspector'
import { Inspector } from './Inspector'
import { Player } from './Player'

function isFirstAnswers(value: unknown): value is FirstAnswers {
  return typeof value === 'object' && value !== null && Object.values(value).every((item) => typeof item === 'string')
}

function readFirstAnswers(): FirstAnswers {
  const answers: unknown = JSON.parse(document.getElementById(firstAnswersId)?.textContent ?? 'null')

  if (!isFirstAnswers(answers)) {
    throw new Error('start the inspector: the page has no first answers')
  }

  return answers
}

// one script for both pages, and each has one of the two
function hydrate(id: string, render: () => ReactNode): void {
  const element = document.getElementById(id)

  if (element) {
    hydrateRoot(element, render())
  }
}

hydrate(playerElementId, () => <Player />)
hydrate(inspectorElementId, () => <Inspector firstAnswers={readFirstAnswers()} />)
