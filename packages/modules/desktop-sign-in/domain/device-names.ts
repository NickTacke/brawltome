const maxDeviceNameLength = 64
const unnamedDevice = 'Windows PC'

// the approve page shows this name, so nothing invisible or that turns the text around stays in it
const hiddenCharacters = /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu

export function cleanDeviceName(name: string): string {
  const visibleName = name.replaceAll(hiddenCharacters, '').trim()

  // by whole characters, since a cut through an emoji leaves half of it
  const shortName = [...visibleName].slice(0, maxDeviceNameLength).join('').trim()

  return shortName || unnamedDevice
}
