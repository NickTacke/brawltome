import { describe, expect, test } from 'bun:test'
import { repairGarbledText } from '../src/garbled-text'

describe('repairGarbledText', () => {
  test.each([
    ['read as latin-1', 'missÃµes semanais', 'missões semanais'],
    ['read as windows-1252', 'KBÃ‡A', 'KBÇA'],
    ['read as windows-1252, with a character of latin-1', 'Ã\u0081rea', 'Área'],
    ['in another script', 'ãƒ„', 'ツ'],
  ])('repairs a text %s', (_, garbled, text) => {
    expect(repairGarbledText(garbled)).toBe(text)
  })

  test.each(['Horns', 'Jörmungandr', 'ツ', 'São “Paulo”', 'cut off Ã', ''])('leaves %p as it is', (text) => {
    expect(repairGarbledText(text)).toBe(text)
  })
})
