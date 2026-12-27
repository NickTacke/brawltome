# page

The match page with its replay first. The page from before it is still there at `/match/<id>?page=old`.

- Owns: the match read as openings and KOs in order (`match-story.ts`), the result line (`header/`), the list of
  openings and how the page plays them (`moments/`), the review of one player's match (`review/`), the way through a
  set of moments over the picture (`steps/`), the pictures of single moments and what is drawn over the match as it
  plays (`replay/`), the search over the openings (`search/`), the KOs on the replay's seek line (`timeline/`), the clip
  a mark stands for and what pointing at or pressing a mark does (`clips/`), the film that plays a clip on the page
  (`film/`), the scoreboard (`overview/`), the stocks of a player (`stocks/`), a player's dodges (`below/`), how
  everybody moved (`movement/`), what is read about one player (`player/`), and what the sections share (`stats/`).
- Exposes: `ReplayPage`.
- Depends on: `@brawltome/replay-viewer`, which plays the match and draws every picture, and the match folder's viewer
  wiring (`viewer/`), art (`stage/use-match-art.ts`), names, colours and move notation.

It is for matches with insights, so every stock or timed match with a timeline; any other keeps the plain page. Two
sides face each other over the stocks they took. With more than two, and in a timed match, they stand from the first
place down, in a row up to four and in two above that, each with its place (`header/`, `../places.ts`), and everything
below keeps that order. Behind the kind of match stands when it was played, as the match's row in a list says it. On a
narrow page only that and the map stand over the replay, and the result right under it. On a phone held sideways
(`sideways` in `styles.css`) the replay is as high as the screen lets it be with its controls, and the whole header
stands beside it. A timed match's points count up in the replay's corner, where the stocks stand in any other.

## Before the replay can play

A match opens with its art. Until then the viewer shows who plays on the map's picture, with the start button between
them: its rim fills while the art loads, and turns while the replay worker still draws it. Play can be pressed at once,
and the match starts when it can. A match that never gets art plays with the players' portraits, and
so does one whose art fails or takes more than two minutes to be drawn. The page asks for art that is
being drawn every 4 seconds for two minutes, then every 24, and only while its tab is shown (`stage/use-match-art.ts`).

The page's head asks for the map's picture, the timeline and the art's manifest (`../replay-preloads.ts`), so they load
beside the scripts and not after them.

While the timeline downloads, and for a match that has none, nothing on the page plays: the marks are disabled and the
openings are plain rows (`isPlayable` in `viewer/viewer-answer.ts`). The line shows the KOs while it downloads, and is
gone with the rest of the control bar where there is nothing to play.

## Saving

The viewer's save menu has everything there is to save: an mp4 of the whole match or of a clip, and the replay file. A
match that can't play has no menu, so then the header links to the file. The menu also copies a link to the moment shown
(`../link/`). While a clip is picked the viewer
plays it over and over, and shows only the part of the timeline round it, with a frame to drag. Anything pressed
meanwhile, such as a KO, an opening or the timeline itself, moves the clip there (`clips/saved-clip.ts`) instead of the
replay.

## Marks and clips

A clip is the stretch of the match a figure stands for: from just before the first hit to the last one, or the KO. A
figure builds its clips with `clips/clip.ts` and hands them to `useClipMarks()`, whose props make any button

- play the clip in a small film by it, when it is pointed at or focused, and
- play the clip in the replay at the top of the page when it is pressed, with a button there that leads back and, for a
  figure with several clips, a step to the next one.

The film floats over its mark (`film/MarkFilm.tsx`), one for all the marks of a section, so nothing on the page moves. A
mark without one (`MarkPlace` in `clips/pointing.ts`) opens nothing when it is pointed at. A finger has nothing to point
with: a tap on a mark plays its clip in the replay.

`film/` is the one film for those marks and the scoreboard. Its rules are pure functions with tests: how much of a clip
plays (`pace.ts`), what the picture shows (`camera.ts`), the pieces of the line under it and whose turn it is
(`film-pieces.ts`), and who may play (`playing.ts`). `film-loop.ts` does the drawing. The rules that matter when changing it:

- The camera stands still: one picture holds the whole clip. Only where that would make the players small, as for a
  stock that is taken, does it move, in one slow glide. It never leaves the bounds of the game's own camera, so past them
  the player who is sent out is in the game's bubble at the edge of the picture.
- A film of a KO plays on until the game's KO effect is over, or to the end of the match.
- A film plays at the match's own speed to its end and cuts back to its start. It never fades, slows down or stands on a
  picture.
- It draws over the match what is switched on in the replay's View menu, nothing of its own, and the stills follow the
  menu too.
- One picture moves at a time on the whole page. The film that started last plays and the one before waits, and the
  replay stops when a film is on or when it is scrolled out of view.
- A film shows nothing until its first picture is drawn whole, and keeps its last whole picture while art is on its
  way, so no face tile ever stands in for a fighter.
- Pointing sends no request and moves nothing on the page. With reduced motion a film is its still at the first hit.
  A match without a replay has no films, and its marks can't be pressed. Its scoreboard shows the facts alone.

## The scoreboard

Right under the replay every player has a panel, the winners first (`overview/PlayerPanel.tsx`): the stocks they took,
their damage by weapon and a row of stats, all read once in `overview/board.ts`. Each part of a panel opens a film with the
facts behind it under it, such as which weapon hit how often. The facts are cells (`overview/film-cell.ts`), each with the
clip that shows it, built per part in `stock-cells.ts`, `damage-cells.ts` and `stat-cells.ts`. A move
is best shown by a stock it took, then by a string it started, and no two moves of a weapon show the same moment while
there is another (`clips-of-each.ts`). Moves that only landed together share one, which plays once with all of them lit.

The film floats under the board, as wide as the player's side, so it never covers a panel; in a low window it takes the
best room there is (`overview/film-place.ts`). When it opens, moves on and closes is in `overview/film-control.ts`: a pointer
on its way into the film crosses other parts without changing it. Where the sides stand under each other, as on a phone,
a tap opens it under the player's own panel.

The timeline is the line in the viewer's control bar, or the replay's bottom edge on a phone, with the face of who lost
each stock, in grey when they fell by themselves. `timeline/ko-places.ts` keeps the faces off each other, but gives them
two thirds of the line at most: with more KOs than that they overlap, so each stays near its moment. What everyone was
at shows in the replay's corner, and over the line for the moment pointed at. Pointing at a KO says who took it, with
what and at how much damage in a line of words over it, with no picture: the replay is right above, and a press plays it
there.
A finger's tap on or near a face plays that KO too (`timeline/ko-tap.ts`), as a face that moved on for its neighbour
stands seconds after its moment. A tap further off goes to its spot on the line, and a drag on the line moves through the
match. On a phone that drag can start on a face too, where a wider line has faces large enough to be pressed themselves.

Moves are written as players write them, such as `dAir` and `nLight` (`replay/cast-code.ts`), and a gadget by what it
is. A greatsword string is written as the light attacks that were pressed for it.

Below the replay a colour is always the player who did it, so no section needs a key.

## Watching one hit

An opening in the list, or a KO on the timeline, plays the match on from a little before it. Everything else that stands
for a part of the match, a stop of the review or a mark further down the page, plays and halts on its hit, slowed just
before it: the first hit of an opening, and for a KO the one that took the stock (`haltOf` in `clips/clip.ts`). A fall
halts just before the KO, while the player is still drawn. Play goes on from there. A mark that is one of a set
(`ClipSet`) lets the replay step through the others.

What is being watched stands on the picture (`steps/StageSteps.tsx`): its set and place in it, what the hit player did,
the string that fills in as it lands, and the buttons to go back, watch again, go on and leave, each in the same
place from one moment to the next. While the replay stands on a hit with more to come, the button
to watch again plays the rest instead: "Play string", then "Play KO" (`moments/rest.ts`). A string that is played on
ends at its last hit, and the next press lets the match go on. After a single hit the first press does. On a narrow page
the same stands in a bar at the foot of the window (`steps/StepBar.tsx`), while any of the replay is on the screen. A
stop of the review and the clip of a mark are both told as one `StepRun` (`steps/read-step-run.ts`), so they look and
work the same.

It only ever says what was asked for last (`watched` in `moments/use-moment-drive.ts`, read in `steps/read-watched.ts`),
and nothing once the replay was moved by hand or while a clip is picked. The keys go through the same set. Whatever is
played from further down takes the page back to the replay first. A phone held sideways has it on the picture too.

Fullscreen shows nothing of the page but the viewer, so what stands on the picture moves into it there, on any screen
(`steps/use-fullscreen-stage.ts`), with the button that starts the review, which the page has beside the replay or at
its foot. The way back to a mark leaves fullscreen first.

A KO belongs to the opening whose last hit sent the player out, also when the insights credit none because the way to the
blast line took a while. So every hit is in the list once, and only falls and KOs by a teammate stand there without an
opening.

## Searching the openings

The field over the openings narrows the list by what landed, how it ended, what the enemy was caught in and, with more
than two players, who was hit (`search/`). Only what happened in the match is offered, each with how many openings it
leaves. A pick replaces the one of its own group, and picks of different groups narrow the list together
(`search/search-option.ts`). The faces and the KOs button under the field are such picks too.

What is found is marked on the timeline, which then shows only the KOs among it, and the replay's previous and next
buttons go through it. Under a finger the menu is a sheet from the bottom, so the keyboard only comes when its field is
pressed. `/` opens the search, `N`, `P` and `R` step on, back and watch again.

## The review

Beside the openings is the review of the picked player's match (`review/`): what they kept doing that got
them hit, each with its hardest times, and then every stock they lost. It is watched stop by stop to its end, and no
moment is in it twice, so a habit says how many of its times it shows. A match without a habit begins with the hardest
hits instead.

The habits are read in `player/lessons.ts`: an own move or a dodge that kept getting punished, stocks lost early and
kill chances that took no stock. Each has a smallest number of times, so one that happened once is no habit. They are
ranked by the damage they cost. What a player was doing when hit is the lead of the opening in the insights.

## The picked player

The page is about one player at a time (`../use-picked-player.ts`): the review, the stocks, the dodges and the bright
line of the movement table all follow the same pick, wherever it is made. A match opens on the visitor's own verified
player if they played in it, else on the player whose page it was opened from, else on the first who
lost (`../opening-player.ts`). The row of a player's page says where it came from in the history entry, not the address, so
a link to a match is the same for everybody and a reload keeps it. The own player is known only once the rail has
read the account, which every page does anyway; the server's html never knows it. Until that read is done the pick
may still turn to the own player. After it, a player the visitor has seen, by the bar coming into view or the review
being opened, stays, and what they pick themselves always stays, as does the player whose review they watch.

The bar over the sections (`stats/PlayerBar.tsx`) picks the player and stays at the top of the window while they
pass. It is one line, 3.75rem high in every match and at every width, as what sticks under it counts on that; what
doesn't fit is never wrapped. Every player is a button with their picture in its frame and their name, the
visitor's own with a quiet "you" where there is room. On a phone with more than two players the others only have their picture, 44px to
touch, and with more than four the picked one too; what doesn't fit scrolls sideways, back to the picked one at a pick. The picked player leads as the title of all below, larger, followed
by "with" their side and "vs" the others, and the keyboard goes with a player who is pressed to the front
(`stats/bar/BarLead.tsx`). The review keeps its own small switch for the same pick.

## The stocks

Under the player bar every stock of the picked player is a bar as long as the damage it took, cut
into the openings that did it, with what the player dealt meanwhile under it (`stocks/StocksSection.tsx`, read in
`player/lives.ts`). Damage no enemy's opening did, as a teammate's, is a grey piece at the end. Over the bars stand the
same habits as in the review, and the enemy move that did the most: pointing at one lights its times up in the bars, a
press keeps them lit, and "Watch" plays them in the replay. In a timed match they are lives. A habit about one enemy
move lights only that move's hits, each with its own damage. On a phone the bars take the whole width beside the most a
stock took, and what the player dealt is only a figure.

## Dodges

Under the stocks stands why the picked player dodged and which way (`below/`). Every dodge has one reason, the first
that fits (`below/dodges.ts`): cancelled into a ground move, right after the stun of a hit, a chase dodge, through an
enemy's swing, off the stage, or none. What came of it is decided by what happened first: their own hit for a dodge made
to hit, an enemy's hit within 75 steps (punished), or the stock for the last dodge of a fall. The frame numbers and
where they come from are in `below/dodge-facts.ts`.

The way of a dodge is told from the enemy it was about, not from the screen (`below/dodge-ways.ts`): in is towards
them, out is away, and up, down and on the spot stay. That enemy is who punished it, whose swing it went through, who
had just hit them, or else who was nearest. With less than a body (80 units) between the two sideways a dodge to
either side counts as out, as it ends further from them. An enemy who is out or waits to come back is nobody to dodge.

The list (`below/DodgeListRow.tsx`, read in `below/dodge-rows.ts`) holds all dodges and every reason there is, the one
that cost most first. The dodges nothing explains are what is left over: their row is the last and steps back, whatever
they cost. Each row says one thing. What it cost, punished or the stock, is in the colour the panel has for punished.
Fine news is in the player's colour: what came of them when none cost anything, or that none were punished. The moves
that punished them stand whole or not at all. One row is always chosen. Pointing at a row, pressing it or tapping it
chooses it, and it stays chosen when the pointer leaves (`below/use-dodge-pick.ts`). A pointer that crosses rows on its
way to the picture or the panel changes nothing: a row waits for a pointer that is headed there to stop
(`below/aim.ts`, `below/use-rested.ts`).

The picture (`below/DodgeScreen.tsx`) is about the chosen row and stands on its costliest dodge. It plays the row's
dodges while the pointer rests on the row, the picture or a part of the panel, or after a tap until it leaves the
screen, and never before that. Its camera is the one of the players' films, made to follow sooner and to go past the
edge of what the game shows for a dodge made off the stage (`below/dodge-picture.ts`). The still is the first view of
its film: where the camera has to travel to the dodge, the film begins at the first step of its run-up from which the
picture holds where the two are in the still, so nothing jumps when it starts. The line under the picture
(`below/DodgeLine.tsx`) tells the dodge that is showing: which of how many, why and which way, and what came of it. A
press plays what the picture shows in the replay at the top, from the dodge it is at.

The panel beside the picture (`below/WaysPanel.tsx`) shows which way the chosen row's dodges went and where they
were punished, told from the enemy, who is always on the right. Round the player stand eight ways, each a piece as
large as its count (`below/RingChart.tsx`, `below/ring-geometry.ts`). The three on the enemy's side went towards them
and the three on the other side away: a side's pieces stand a hairline apart with a clear gap to up and down, so each
side reads as one fan. The dodges on the spot are a ring round the middle that is always as thick, so many of them take
no room from the ways. What was punished or cost the stock is white in every match: the root of a piece, and in the
middle ring its share of the way round, from the top. The ring is nearly as tall as wide, its middle is the middle of
the panel, and the title stands over its top left corner.

Every figure of the panel stands at what it counts and says how many of those dodges were punished, as a row of the
list does: white when some were, the player's colour, quieter, when none were, and a lost stock counts as punished.
There are five: away from the enemy and towards them next to their three pieces, up over its piece, down under its
piece, and on the spot in the middle under the player. Together they are the row's. The words of a side are always
next to its pieces (`below/side-place.ts`): beside them, past their far end, when those are short, else right over
or under them at the far end of the room, on the side of the shorter diagonal and never under the title. The sides are
named in whole words, with the enemy's name or "the enemy" when the dodges were about several or the name is long
(`below/dodge-parts.ts`). "Dodges punished" stands once. The line under the picture names a dodge in the same words.

Everybody in the panel is the whole legend in their skin and colours, standing with nothing in hand, at one size: the
player in the middle looking at the enemies at the far right, and those back (`below/PlayerArt.tsx`,
`below/LegendPicture.tsx`). That pose is the one a match opens with, before anybody holds a weapon, so the art of
every player of every match has it (`below/stance.ts`). A portrait holds each place until the match's art has drawn
the legend and stays where it never does, so nothing moves or is empty while the art loads. A match in which one
player can't be drawn standing shows portraits for all of them. Nothing covers a figure.

Pointing at a way or at a side's figure plays those dodges of the chosen row, and a press keeps it until it is pressed
again or another row is chosen. A side is its three ways together, which light up together. The six ways of the two
sides have no figure of their own: while one is looked at, its words and figure stand after "Dodges punished". The
places to point at are the parts of the drawing the ways point to, not only their pieces, and since a clipped button
shows no outline the ring draws the keyboard's mark itself. The words in the drawing grow and shrink with it.
They stop shrinking where they could no longer be read, so in a drawing under 410px wide, as on a phone, they take
more of it: a side's words are placed a second time for that room and the drawing's own width shows the pair that
fits, so they touch no legend and no piece and begin in line with the title, which has its own line there.

All of it is read from the timeline, which comes after the page. Until then the section stands there with empty panels
as large as the full ones (`below/DodgesComing.tsx`), so nothing under it moves. A match whose timeline never comes, or a
player who never dodged, has no section.

## Movement

The last section (`movement/`) says how everybody moved: jumps, dashes, dash jumps, fast falls, dodges and gravity
cancels. More is not better, so nobody is marked. All but the fast falls are the match's own counts
(`movement/movement.ts`); jumps count the ones in the air too.

Fast falls are counted from the timeline (`movement/fast-falls.ts`), which says at every step whether the game asked
for a player's fast fall. A stretch of that is one fast fall. Two stretches are the same fall when the player neither
landed, stopped, went up nor lost the stock between them: a swing or another animation takes the fast fall's place for a moment, and that is
no second fall. A match without the timeline shows a dash for them and all other numbers as they are.

A count is only fair to compare when everybody was in the match about as long. The time a player had is the time of
their lives. The switch at the title shows counts or how often a minute of that time; until a visitor picks, a match
shows counts when the shortest time is at least 85 % of the longest, else the rate. The pick is kept in the browser
for every match (`movement/use-move-measure.ts`).

Everybody stands in one plain table in large type (`MoveTable.tsx`), the picked player bright: on a wide screen a
player is a line and a way of moving a column, on a small one it is turned, so the players stand side by side under
their pictures, in smaller type from five players on. Both are real tables with named lines and columns, a caption
that says which number is shown, the picked player marked as current, and "not known" said for a dash. Nothing loads
or moves on pointing, and a timeline that comes late only turns the dashes into numbers in their place.
