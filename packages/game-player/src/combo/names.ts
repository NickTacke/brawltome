// what a combo's inputs and the moves that come out are called on the page
const names: Record<string, string> = {
  nlight: 'nLight',
  slight: 'sLight',
  dlight: 'dLight',
  nair: 'nAir',
  sair: 'sAir',
  dair: 'dAir',
  rec: 'Rec',
  gp: 'GP',
  nsig: 'nSig',
  ssig: 'sSig',
  dsig: 'dSig',
  'gravity cancel': 'GC',
}

// `sAir` for `sair`. a jump and a chase dodge are words already
export const inputName = (input: string): string => names[input] ?? input

// the same at the start of a sentence, where only a word gets a capital
export function startingName(input: string): string {
  const name = inputName(input)
  const isWord = name === name.toLowerCase()

  return isWord ? name.charAt(0).toUpperCase() + name.slice(1) : name
}
