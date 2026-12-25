// the game's picture for a legend nobody picked, in the tile a player's page shows its legend in
export function UnknownLegend() {
  return (
    <img
      src="/images/legends/random.svg"
      alt=""
      width={112}
      height={112}
      className="size-28 rounded-xl bg-raised object-cover object-top"
    />
  )
}
