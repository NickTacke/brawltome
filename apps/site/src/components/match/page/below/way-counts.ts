type Cost = { punished: number; lost: number }

// what the costly ones are called: punished, or the stock one made off the stage cost. null when none were
export function costWord({ punished, lost }: Cost): string | null {
  if (punished + lost === 0) {
    return null
  }

  if (lost === 0) {
    return 'punished'
  }

  return punished === 0 ? 'lost the stock' : 'punished or lost'
}
