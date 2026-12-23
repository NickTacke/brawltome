// oklch, because equal steps of its lightness look equal, which a rule about readable colours needs
export type Oklch = { lightness: number; chroma: number; hue: number }
type Channels = [number, number, number]

const hexPattern = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

// a typed or pasted colour as #rrggbb, null while it isn't one yet
export function parseHex(text: string): string | null {
  const digits = hexPattern.exec(text.trim())?.[1]

  if (!digits) {
    return null
  }

  const sixDigits = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits

  return `#${sixDigits.toLowerCase()}`
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function fromLinear(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055
}

function hexChannels(hex: string): Channels {
  const channel = (start: number) => toLinear(Number.parseInt(hex.slice(start, start + 2), 16) / 255)

  return [channel(1), channel(3), channel(5)]
}

export function hexToOklch(hex: string): Oklch {
  const [red, green, blue] = hexChannels(hex)
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue)
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue)
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue)
  const greenRed = 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short
  const blueYellow = 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short
  const hue = (Math.atan2(blueYellow, greenRed) * 180) / Math.PI

  return {
    lightness: 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    chroma: Math.hypot(greenRed, blueYellow),
    hue: (hue + 360) % 360,
  }
}

// linear channels, which leave 0 to 1 for a colour no screen can show
function linearChannels({ lightness, chroma, hue }: Oklch): Channels {
  const greenRed = chroma * Math.cos((hue * Math.PI) / 180)
  const blueYellow = chroma * Math.sin((hue * Math.PI) / 180)
  const long = (lightness + 0.3963377774 * greenRed + 0.2158037573 * blueYellow) ** 3
  const medium = (lightness - 0.1055613458 * greenRed - 0.0638541728 * blueYellow) ** 3
  const short = (lightness - 0.0894841775 * greenRed - 1.291485548 * blueYellow) ** 3

  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ]
}

function byteOf(channel: number): number {
  return Math.round(fromLinear(Math.min(1, Math.max(0, channel))) * 255)
}

// the three bytes of the nearest colour a screen can show, for painting many of them fast
export function oklchToBytes(colour: Oklch): Channels {
  const [red, green, blue] = linearChannels(colour)

  return [byteOf(red), byteOf(green), byteOf(blue)]
}

const gamutSlack = 0.0005
const chromaStep = 0.96

function isShowable(colour: Oklch): boolean {
  return linearChannels(colour).every((channel) => channel >= -gamutSlack && channel <= 1 + gamutSlack)
}

// a colour too vivid for the screen loses chroma until it fits, so its lightness and hue stay as picked
export function oklchToHex(colour: Oklch): string {
  let showable = colour

  while (!isShowable(showable) && showable.chroma > 0.001) {
    showable = { lightness: showable.lightness, chroma: showable.chroma * chromaStep, hue: showable.hue }
  }

  return `#${oklchToBytes(showable)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')}`
}
