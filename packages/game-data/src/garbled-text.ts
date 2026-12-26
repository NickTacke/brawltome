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

const everyByte = Uint8Array.from({ length: 256 }, (_, byte) => byte)

const byteOfWindows1252 = new Map(
  [...new TextDecoder('windows-1252').decode(everyByte)].map((character, byte) => [character, byte]),
)

// guild texts and their members' names come as utf-8 bytes read as windows-1252 as often, which has its own characters
// for 80 to 9f. a text that isn't garbled, or can't be read back, stays as it is
export function repairGarbledText(text: string): string {
  const bytes = [...text].map((character) => byteOfWindows1252.get(character) ?? character.codePointAt(0) ?? 0)

  if (bytes.every((byte) => byte < 0x80) || bytes.some((byte) => byte > 0xff)) {
    return text
  }

  try {
    return UTF8_DECODER.decode(Uint8Array.from(bytes))
  } catch {
    return text
  }
}
