import type { KeyboardEvent, PointerEvent } from 'react'
import { useEffect, useRef } from 'react'
import type { ColourRange } from './colour-ranges'
import { areaPoint, colourAtPoint } from './colour-ranges'
import type { Oklch } from './colour-space'
import { oklchToBytes, oklchToHex } from './colour-space'

const paintedWidth = 64
const paintedHeight = 40
const keyStep = 0.04

const keySteps: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -keyStep, y: 0 },
  ArrowRight: { x: keyStep, y: 0 },
  ArrowUp: { x: 0, y: -keyStep },
  ArrowDown: { x: 0, y: keyStep },
}

// every colour of the range in one hue: more colour to the right, lighter to the top
function paint(canvas: HTMLCanvasElement, hue: number, range: ColourRange) {
  const context = canvas.getContext('2d')
  const image = context?.createImageData(paintedWidth, paintedHeight)

  if (!context || !image) {
    return
  }

  for (let index = 0; index < paintedWidth * paintedHeight; index += 1) {
    const point = {
      x: (index % paintedWidth) / (paintedWidth - 1),
      y: Math.floor(index / paintedWidth) / (paintedHeight - 1),
    }

    image.data.set([...oklchToBytes(colourAtPoint(point, hue, range)), 255], index * 4)
  }

  context.putImageData(image, 0, 0)
}

type ColourAreaProps = { label: string; colour: Oklch; range: ColourRange; onChange: (colour: Oklch) => void }

// dragging, tapping or the arrow keys move the pick. only colours of the range are in it
export function ColourArea({ label, colour, range, onChange }: ColourAreaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const point = areaPoint(colour, range)

  useEffect(() => {
    if (canvasRef.current) {
      paint(canvasRef.current, colour.hue, range)
    }
  }, [colour.hue, range])

  function pickUnderPointer(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const under = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height }

    onChange(colourAtPoint(under, colour.hue, range))
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    pickUnderPointer(event)
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      pickUnderPointer(event)
    }
  }

  function nudge(event: KeyboardEvent) {
    const step = keySteps[event.key]

    if (!step) {
      return
    }

    event.preventDefault()
    onChange(colourAtPoint({ x: point.x + step.x, y: point.y + step.y }, colour.hue, range))
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${label} shade`}
      aria-valuetext={oklchToHex(colour)}
      aria-valuenow={Math.round(point.x * 100)}
      onPointerDown={startDrag}
      onPointerMove={drag}
      onKeyDown={nudge}
      className="relative h-28 cursor-crosshair touch-none rounded-md ring-1 ring-line outline-offset-2"
    >
      <canvas ref={canvasRef} width={paintedWidth} height={paintedHeight} className="size-full rounded-md" />
      <span
        className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.5)]"
        style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%`, backgroundColor: oklchToHex(colour) }}
      />
    </div>
  )
}
