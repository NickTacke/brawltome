import { ringFrame } from './ring-geometry'

const { size } = ringFrame

export function acrossOf(x: number): string {
  return `${(x / size.width) * 100}%`
}

export function downOf(y: number): string {
  return `${(y / size.height) * 100}%`
}

// a length of the drawing as css, which grows and shrinks with it
export function unitsOf(units: number): string {
  return `${units / (size.width / 100)}cqw`
}
