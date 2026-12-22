// what somebody typed to find a guild: part of a name, and a place when it is a number or #12
export type BoardFind = { name: string; place: number | null }

export function parseBoardFind(text: string): BoardFind {
  const number = /^#?(\d{1,6})$/.exec(text)

  return { name: text, place: number ? Number(number[1]) : null }
}
