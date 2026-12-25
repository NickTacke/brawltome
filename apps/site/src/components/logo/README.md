# Logo

The moving logo on Home: the book floats a little, and the fire burns around it.

- `MovingLogo.tsx` draws it. The server sends it at rest, and that is also what visitors who ask for less motion keep.
- `use-logo-motion.ts` moves it on every frame while it is on screen and the search isn't open.
- `logo-frame.ts` is one moment of the whole logo. `flames.ts` is the fire above the book: a swell runs up both sides,
  each flame gets longer as it passes, and then its end bends over. `rhythm.ts` is the timing, which never repeats.
- `flame-edges.ts` holds the outlines of the fire at rest, in the logo's 500 by 500 units. `flames.ts` refers to points
  on it by number.

Only one can be on a page, because its colours have fixed ids. The site's other pages show
`public/images/logo.png`.
