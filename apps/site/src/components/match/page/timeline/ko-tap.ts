// how far from the middle of a face a finger still means that KO
const reachPx = 14

// the face under a finger, or the nearest one it can have meant. one that can't be pressed is left to the line
export function faceNear(clientX: number, faces: HTMLButtonElement[]): HTMLButtonElement | null {
  const reached = faces.flatMap((face) => {
    const { left, width } = face.getBoundingClientRect()
    const distancePx = Math.abs(clientX - left - width / 2)

    return !face.disabled && distancePx <= reachPx ? [{ face, distancePx }] : []
  })

  const nearest = reached.toSorted((one, other) => one.distancePx - other.distancePx)[0]

  return nearest?.face ?? null
}

// a press on the face as a pointer makes it: with a click count, as one without counts as a press by key
export function pressFace(face: HTMLButtonElement): void {
  face.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
}
