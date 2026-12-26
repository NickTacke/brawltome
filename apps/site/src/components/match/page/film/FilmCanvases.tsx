import type { FilmRefs } from './use-film'

type FilmCanvasesProps = Pick<FilmRefs, 'shownRef' | 'draftRef'> & {
  // the picture's size
  className: string
}

// the film's picture, and under it the canvas each picture is drawn on before it is shown
export function FilmCanvases({ shownRef, draftRef, className }: FilmCanvasesProps) {
  return (
    <span className={`relative block bg-ink ${className}`}>
      <canvas ref={draftRef} className="invisible absolute inset-0 size-full" />
      <canvas ref={shownRef} className="relative block size-full" />
    </span>
  )
}
