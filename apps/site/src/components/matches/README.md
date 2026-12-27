# Matches

The `/matches` page: the visitor's own matches session by session, everyone's by who uploaded them, the visitor's
replays from old patches, and uploading.

- `MatchesView.tsx` is the page, for every kind of visitor. `matches-model.ts` holds what the server hands it, and
  `use-fresh-page.ts` takes over newer versions of it without going through the route, so a failed one costs nothing.
  When a queue or a search fails, the page stays as it was and says so in the place of the list; only a page that never
  came is left to the site's error page.
  The router forgets a failed answer once something else is shown (`use-load-again.ts`), so it is never shown first when
  the visitor comes back.
- `head/` is the title with the page's one action, and the choices under it. `viewsOf` in `matches-model.ts` says which
  lists are offered: only those with something in them for the visitor. Everyone's list leaves unranked matches out until
  the visitor turns them on.
- `search/` is the field that narrows every list to the matches with each typed word in a player's name, a legend's or
  the map's. The text is `q` in the address and goes with the queue to the api, whose limits `search-text.ts` repeats.
  The letters of one search share a step in the browser's history, and picking a tab is a step of its own.
- `upload/` sends replay files, picked or dropped, and lists the ones still being read, those that weren't taken, and
  for an hour a link to each match that didn't end up at the top of the list. A file that was a match already keeps its
  link until the next upload, or until the visitor leaves the page.
  `send-replays.ts` waits for room when the api holds as many unread ones as it may. `upload-run.ts` holds the running
  upload outside the page, so it goes on while the visitor looks at a match, and closing the tab asks first.
- `list/` is the matches. `line-of.ts` reads a match through one player, `MatchLine.tsx` draws it: their side, the
  score, the other side. Every line says which match it was: from a tablet on by the map's picture, and beside
  one face also its name, on a phone by the name under the opponents and, beside one face, the picture as well. The
  map's name is never cut for the best string, which shows as many moves as fit in what is left (`BestString.tsx`).
  `sessions.ts` cuts the visitor's matches where they stopped playing, by when each was played. What they uploaded
  without their linked player in it, such as another account's, stands between those as sittings (`your-runs.ts`), and
  so does everything of a visitor who linked no player.
  `sittings.ts` does it for everyone's, by the same times and by the players who keep coming back.
  `played-at.ts` says when that was: by the uploaded file, or else by when another site sent the match, seconds after
  its end. A match nobody knows the time of shows its patch instead.
  A list says when it was once, in its head: a session its day, with its hours once Show more can't add to it, and a
  sitting how long ago its newest match was. In a search of their own matches each line says it.
  A sitting of eight or more shows its newest five, and its last line (`FoldLine.tsx`) opens the rest.
  `use-match-pages.ts` holds the pages opened with Show more. When the first page or the visitor's record changes, it
  reads them again, far enough to keep the matches in the window where they are. At the top of the page new matches
  just show up.
  The visitor's own matches a search found stand in one run (`FoundList.tsx`). The api counts them on every page, so
  their number and record don't wait for Show more.
  An empty list of their own leads to everyone's for the same queue and search, if that has some (`EmptyList.tsx`).
- `memory/` is what the page looks like at each step of the browser's history: the pages opened with Show more and the
  runs that were unfolded. A list draws itself from it when the visitor comes back from a match, so they stand where
  they were. It is this tab's memory only, and a list opened anew starts from its first page. Signing out empties it
  (`account/leave-account.ts`).
- `older/` is the list of replays from before patch 10.09, for a visitor who uploaded any. Those name their players
  without ids, so `line-of.ts` reads them through nobody: the winners first, a score in neither side's colour, no links
  to profiles and no record. A line shows its patch, on the first one of a run. The api says with the visitor's uploads
  whether there are any, and only then is the list asked for.
- `MatchView.tsx` is the plain page of a match the review page isn't made for, such as a free for all.

An older api leaves out a player's best string and when a match was played: a line then has no string, and counts from
its upload. One that doesn't know of older replays has the page do without that list, and one that
doesn't know of searching sends every match.
