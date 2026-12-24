// the replay api sends numbers that change every step as the change since the last step that had one, the first from 0.
// no Node APIs

// runningSums gives the numbers themselves, null for a step without one
export function runningSums(changes: Array<number | null>): Array<number | null> {
  let sum = 0

  return changes.map((change) => {
    if (change === null) {
      return null
    }

    sum += change

    return sum
  })
}
