import { hydrateRoot } from 'react-dom/client'
import { playerElementId } from './element'
import { Player } from './Player'

const element = document.getElementById(playerElementId)

if (!element) {
  throw new Error('start the docs player: the page has no player element')
}

hydrateRoot(element, <Player />)
