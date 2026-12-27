import type { ReactNode } from 'react'
import { MomentPicture } from './MomentPicture'

// draws a tile's picture of the match, false while its art is on its way
export type DrawTile = (canvas: HTMLCanvasElement) => boolean

// twice as wide as it shows, for a sharp screen
const tileSize = { width: 240, height: 135 }

type PictureProps = { draw: DrawTile; children?: ReactNode }

function TilePicture({ draw, children }: PictureProps) {
  return (
    <span className="btv-tile-picture" aria-hidden="true">
      <MomentPicture draw={draw} size={tileSize} />
      {children}
    </span>
  )
}

export type Switch = { label: string; isOn: boolean; onChange: (isOn: boolean) => void }

// something drawn over the match, switched by a picture of it. children lie over the picture as they do over the stage
export function SwitchTile({ label, isOn, onChange, ...picture }: Switch & PictureProps) {
  return (
    <div className="btv-tile">
      <TilePicture {...picture} />
      <label className="btv-tile-name">
        <input type="checkbox" checked={isOn} onChange={(event) => onChange(event.currentTarget.checked)} />
        {label}
      </label>
    </div>
  )
}

type ChoiceTileProps = PictureProps & { label: string; isChosen: boolean; onChoose: () => void }

// one of a few, chosen by its picture
export function ChoiceTile({ label, isChosen, onChoose, ...picture }: ChoiceTileProps) {
  return (
    <div className="btv-tile">
      <TilePicture {...picture} />
      <button type="button" className="btv-tile-name" aria-pressed={isChosen} onClick={onChoose}>
        {label}
      </button>
    </div>
  )
}
