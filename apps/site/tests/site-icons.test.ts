import { expect, test } from 'bun:test'
import { Route } from '../src/routes/__root'

const publicFolder = new URL('../public', import.meta.url).pathname

async function publicFile(path: string): Promise<DataView> {
  return new DataView(await Bun.file(`${publicFolder}${path}`).arrayBuffer())
}

async function iconLinks() {
  const head = await Route.options.head?.({} as never)

  return (head?.links ?? []).filter((link) => link?.rel === 'icon')
}

// an ico starts with a count and one 16 byte entry per picture, whose first two bytes are the width and height
function icoSizes(file: DataView): string[] {
  const count = file.getUint16(4, true)

  return Array.from(
    { length: count },
    (_, index) => `${file.getUint8(6 + index * 16)}x${file.getUint8(7 + index * 16)}`,
  )
}

// a png holds its width and height at bytes 16 and 20
function pngSize(file: DataView): string {
  return `${file.getUint32(16)}x${file.getUint32(20)}`
}

test('the tab icons have the sizes the page promises', async () => {
  const links = await iconLinks()
  const promised = links.map((link) => [link?.href, link?.sizes])

  expect(promised).toEqual([
    ['/favicon.ico', icoSizes(await publicFile('/favicon.ico')).join(' ')],
    ['/favicon.png', pngSize(await publicFile('/favicon.png'))],
  ])
})

test('the home screen icon has the size iOS asks for', async () => {
  expect(pngSize(await publicFile('/apple-touch-icon.png'))).toBe('180x180')
})
