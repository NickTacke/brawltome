// a face further off than this many times its place in the row can't reach the next one, however narrow the line
const farthestReach = 0.12

// where each KO's face stands on the seek line, for a CSS left: at its moment, or right after the face before it where
// the two would cover each other, and none past the line's end. the line's width is only known to the browser, so it
// works this out. --face-step is a face and the room after it
export function koPlacesOf(shares: number[]): string[] {
  return shares.map((share, index) => {
    const reaches = shares.slice(0, index + 1).flatMap((earlier, earlierIndex) => {
      const facesBetween = index - earlierIndex
      const isInReach = share - earlier <= facesBetween * farthestReach

      return isInReach ? [`${earlier * 100}% + ${facesBetween} * var(--face-step)`] : []
    })

    const facesAfter = shares.length - 1 - index

    return `min(max(${reaches.join(', ')}), 100% - ${facesAfter + 0.5} * var(--face-step))`
  })
}
