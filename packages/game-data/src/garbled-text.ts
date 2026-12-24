const UTF8_AS_LATIN1_SEQUENCE = /[\u00c2-\u00f4][\u0080-\u00bf]/u
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

// the game's api sends some names and texts as utf-8 bytes read as latin-1. null for a text that isn't garbled
// one whole-string Latin-1 layer only; persistence requires exact stored evidence before using it
export function decodeGarbledText(value: string): string | null {
  const characters = [...value]

  if (characters.some((character) => character.charCodeAt(0) > 0xff) || !UTF8_AS_LATIN1_SEQUENCE.test(value)) {
    return null
  }

  try {
    const decoded = UTF8_DECODER.decode(Uint8Array.from(characters, (character) => character.charCodeAt(0)))

    return decoded !== value && !UTF8_AS_LATIN1_SEQUENCE.test(decoded) ? decoded : null
  } catch {
    return null
  }
}
