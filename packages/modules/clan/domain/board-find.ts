// what somebody typed to find a guild: part of a name, and a place when it is a number or #12
export type BoardFind = { name: string; place: number | null }

export function parseBoardFind(text: string): BoardFind {
  // places start at 1
  const number = /^#?([1-9]\d{0,5})$/.exec(text)

  return { name: text, place: number ? Number(number[1]) : null }
}
