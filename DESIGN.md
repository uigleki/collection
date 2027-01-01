# DESIGN — Perfect Collection

The design rules the code cannot show.
The user's decisions in `docs/adr/` outrank them.
The site should meet the three criteria the collection applies to works (docs/why.md): creative love, internal coherence, authentic beauty.

## The home page

- It opens on everything at once: the first screen shows every cover and every song as "artist - title", on a phone and on a laptop.
- Below it is an ordinary list, one work to a row, and then the songs.
  Scrolling is native, vertical and never held back.
- The list and the overview hold the same things.
  So what the visitor presses in the overview is itself what flies to its place in the list, and Back flies it home.
  However far away the place is, the way is at most one screen long.
- A work the visitor scrolls to comes in from the side, once.
  What has been seen, and what flies past too fast to be looked at, is simply there.
- In the list a song's name leads: it is the largest, its artist stands small beside it, and the sentence about it small and quiet below.
  There are many songs, so none has a color of its own, neither its name nor the ground.
- A song in the list is only read: nothing about it says it could be pressed, and nothing happens when it is.
- Wherever the visitor turns back up in the list, the way to the start is there, in the lower right corner: a thumb reaches it, and no line begins there.
  What stands on the screen flies home with it, and Back does not lead down again.
- The page ends on one line and a full moon that stands still.
  By day it is pale, and where its seas are the sky shows through, so it belongs to the sky it stands in.

## The essay

- It is read from the first word to the last, so it is one column at every width.
  What it says in a line or two stands large, the trick steps back, and the truth has a line beside it.
- The ground follows what it speaks of: warm for what is true, grey and cold for the shortcuts, and at the end the same dawn and the same moon as on the home page.
  It changes over several seconds, so the reader notices it only afterwards.
  The shortcuts are grey because they have little color, and only a little darker than the rest: the trick is written in the quiet color, and it must read as easily there as elsewhere.
- The last line has the sky to itself, and the moon is out only once the text before it has left its place.

## The ground

- The page stands on the light of whatever the visitor looks at: a work's cover, all the covers at once in the overview, one calm light for all the songs, the hour before sunrise at the end.
- It moves the way Apple moves an album's cover behind the lyrics: the picture is enlarged until no detail is left, in three copies that turn over each other.
  A new light comes in from the side the visitor moves towards and is stirred into the old one, not faded over it: two colors half mixed all over the screen would be a third one that belongs to neither.
- A light has only colors its cover has.
  Blurring a cover would mix yellow and blue into a green that is not on it, so its colors are found first and only their places are blurred.
- Every light is brought to the same lightness for its theme, so all text on it meets WCAG AA wherever it stands.
- Where it cannot be drawn, and with reduced motion, the same lights stand still and fade over each other.

## Motion

- Fluid (ADR 0004): every motion responds at once and can be interrupted or reversed on the way, at the speed it has.
- Everything moves on the springs in `src/client/motion.ts`, without bounce; only what a finger throws may swing past its place.
- One thing is looked at at a time.
  What flies goes first, and what stands around it comes out as it lands.
- What goes across is a little behind what goes up or down, so a way is a slight bow.
- Only transform and opacity move, and the compositor moves them.
- What moves without being asked to, the rows of songs and the ground, can be paused on every page, in the same place, and the choice is remembered.
  They also slow down until they stand when nobody has done anything for 20 seconds, and then nothing is drawn any more: a page left open must not use up the battery.
  Whatever the visitor does next lets them go on from there, but not what they have paused themselves.
- With reduced motion everything is in its place at once, also when it is asked for while the page is open.

## Pages

- Every page is a complete HTML file, so it reads without JavaScript.
- Each file carries the other pages with it, so opening one never waits for the network.
- Between the list and a work's page the cover and the words under it travel as one, and the list moves with them as a camera would.
- A work can be pulled down to go back, and swiped to the next one; Escape and the arrow keys do the same.
- The page a visitor returns to is where they left it, or where the work they ended at stands.
- Between the overview and the list the keyboard's focus goes along with what flies, there and back; back from a work it is on that work in the list.
- Nothing lies over text that is being read: on a phone the way back leaves while the reader goes on, and returns as they turn back.
- What can be pressed says so before it is pressed: a cover rises, a line is underlined.

## Type

- Each title's language is data (`lang` in `src/content/catalog.ts`), never guessed from its characters: Han unification gives Chinese and Japanese the same code points, and Japanese titles need the Japanese font.
- A Japanese title of several phrases is only broken after one of them.
- The names of the kinds are the largest letters in the list, Music like the others; on a wide screen a work's title beside its cover is larger.
- Text is never painted in another font first: every font is preloaded, small, and waited for.
- The left edge of large letters is set to the edge of the covers, not to the empty space in front of the letter.

## Platform

- No framework: the browser does what one would be used for.
- Baseline widely available features need no fallback; newer ones, like the Navigation API, have the browser's ordinary behavior as theirs.
  There, too, the way back from a work leads to its place in the list.
- The site has no loaders, sound, cookies or trackers, and loads nothing from elsewhere.
