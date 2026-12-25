import { paintOf } from './LogoPaints'

export function Sword() {
  return (
    <>
      <path
        d="M219 116L256.5 110L294 116L311.5 147L287 158.5L290 175.5L326 181.5L355 233L298 252L256.5 297L215 252L158 233L187 184L223 176L226 158L201.5 147Z"
        fill={paintOf('glow')}
      />
      <path
        d="M225 123L256.5 117L288 122L297 138L274.5 150L282 183L321 190L341 227L294 240L256.5 278L219 240L172 227L192 191L231 183L238.5 150L216 138Z"
        fill={paintOf('steel')}
      />
      <path d="M219 240L256.5 278L294 240L256.5 274Z" fill="#8ff5e4" opacity={0.6} />
      <path d="M216 138L238.5 150L237.8 152.8L214.8 140.2Z" fill="#1c655d" />
      <path d="M297 138L274.5 150L275.2 152.8L298.2 140.2Z" fill="#1c655d" />
      <path d="M256.5 191.5L294.5 206L256.5 229L218.5 206Z" fill="#e4fffa" />
      <path d="M256.5 191.5L294.5 206L256.5 229Z" fill="#cdf8ef" />
    </>
  )
}
