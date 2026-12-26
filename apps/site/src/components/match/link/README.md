# link

What a match is called where only its link is seen: the tab, a chat, a feed.

- Owns: the words, who against whom with the score, the map, the queue and the legends (`link-words.ts`), and the tags
  a link preview reads, with the map's picture (`link-meta.ts`).
- Also: a moment in the address, `?t=83.46` in seconds (`moment-address.ts`). The viewer's save menu copies one, the page
  opens halted there, and a time that isn't one or is past the end is ignored. The page never writes to the address, so
  the way back stays as it was.
- Exposes: `matchMeta`, for the route's head, and `moment-address.ts`.
- Depends on: how the match lists read a match (`matches/list/match-row-model.ts`). So a link says the same score as the
  list, and works for every kind of match, also one without insights or whose replay is still being read.

Player names are any text. React escapes them in the head; here they are cut, lose the characters nobody sees, and a
name from right to left is set apart so it can't turn the score around.
