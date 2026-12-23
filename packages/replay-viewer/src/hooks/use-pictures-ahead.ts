import { useEffect } from 'react'

// usePicturesAhead loads pictures before they show, so a face that shows for a moment is there at once
export function usePicturesAhead(urls: string[]): void {
  const key = JSON.stringify([...new Set(urls)])

  useEffect(() => {
    const images = readUrls(key).map((url) => {
      const image = new Image()

      image.src = url

      return image
    })

    // the browser may forget a picture nothing holds
    return () => {
      images.length = 0
    }
  }, [key])
}

function readUrls(key: string): string[] {
  const parsed: unknown = JSON.parse(key)

  return Array.isArray(parsed) ? parsed.filter((url) => typeof url === 'string') : []
}
