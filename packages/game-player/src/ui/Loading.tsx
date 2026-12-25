// over the picture while the game loads. the line below the picture is the one that is read out
export function Loading({ percent }: { percent: number }) {
  const isIn = percent >= 100

  return (
    <span className="btg-loading" aria-hidden="true">
      <span className="btg-said">
        {isIn ? 'Starting' : `Loading ${percent}%`}
        {!isIn && (
          <span className="btg-bar">
            <span style={{ transform: `scaleX(${percent / 100})` }} />
          </span>
        )}
      </span>
    </span>
  )
}
