import { useEffect, useRef, useState } from 'react'
import { readRootFontSizePx } from '../root-font-size'

export function useWidthRem(initialRem: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [widthRem, setWidthRem] = useState(initialRem)

  useEffect(() => {
    const element = ref.current

    if (!element) {
      return
    }

    const measure = () => setWidthRem(element.clientWidth / readRootFontSizePx())
    const observer = new ResizeObserver(measure)

    measure()
    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  return { ref, widthRem }
}
