// sizes in the stylesheet follow the root font size, so px worked out from a rem size has to scale with it
export function readRootFontSizePx(): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
}
