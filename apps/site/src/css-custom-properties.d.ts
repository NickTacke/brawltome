import 'react'

declare module 'react' {
  // lets a style set a css custom property, such as tailwind's ring colour, without a cast
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined
  }
}
