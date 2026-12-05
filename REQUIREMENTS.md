# tx-dom: requirements

What the user wants, built from their feedback. Rebuilt by `palladium req` from
`.palladium/requirements.yaml`; don't edit it by hand. Full history: `palladium req show R-001`.

## Active (66)

### Ai

- **R-043** Bots think on a separate thread from the game (a Web Worker in the browser, a worker thread on the server), starting when their turn starts so the thinking overlaps the pause a bot already takes before it moves; the screen never freezes while a bot thinks, and one room's bot never holds up other rooms _(changed 2026-12-03)_
  > "Yes let's do this"
- **R-049** Texas 42 bot: while the other team may still hold a trump, the bidder keeps leading trumps (bleeding them) rather than cashing an off or leading a side suit, unless another lead is clearly better; this hand is a test position
  > "Why did the bot throw off ok turn two instead of bleeding the rest if the trumps? [I proposed a test position from his hand plus a tie-break: the bidder keeps leading trumps while the other team might..."
- **R-050** Texas 42 bot bidding: a bot overbids its partner's bid only with high confidence; it never bids more marks than the team needs to win the game; it doesn't gamble a mark bid on getting its partner into the lead with a hand that can't make it; and a weak hand (such as 2-2, 6-5, 3-0, 2-0, 4-3, 6-4, 0-0) is never rated as able to take every trick _(clarified 2026-12-01)_
  > "Well hold on. Before you go claiming it just over rated its odds, what on earth is this hand? In what world does it win 84?"
- **R-059** Texas 42 bots get a larger search budget for every play in the first two tricks of a hand (the opening lead and trick 2), enough to fully solve all of the deals they sample; fewer than a minimum number of solved deals never overrules the old play; afterwards the bidding correction is re-run against the stronger play _(clarified 2026-12-03)_
  > "Also I assume it's extra budget for turns 1 and 2"

### Architecture

- **R-006** Texas 42 comes first: a proper server/client architecture, a properly designed code model, and no bugs
  > "My main priority is Texas 42 being setup with a proper server/client architecture, proper code model done correctly, and working without bugs."
- **R-007** Rebuild properly instead of patching bugs one at a time; rewriting from scratch is allowed
  > "I don't want wackamole on the bugs, the original codebase may be badly done and rebuilding from scratch will be trivial. Don't be afraid to redo it properly"

### Bots

- **R-042** Competent, efficient, strong bots in every game, not just fixes for the symptoms: bidding that weighs what each bid means (32 can't lose a ten count; 33 is about as easy as 32), 84 (a straight off versus the double to the off), Nello regular and doubles-catch-doubles; defence against each bid (against 84, save a double or an off to the double); partner play in 84 (save a domino to catch partner; save an off so it looks like partner could hold it); walkers (when a domino becomes a walker, making walkers by pulling a suit or waiting); tracking who played what to read hands and decide from what is left; no partner conventions: bots keep information hidden from the other team as long as possible (e.g. holding a blank-one keeps the other side guessing about ones instead of letting them throw off the double-one). Claude designs the approach. Tuned in tx-dom first, then brought to the fork _(clarified 2026-12-01)_
  > "No real partner conventions. It's more about changing the information that can be read about the game. For example, if somebody bids 84 their whole hand is basically set out there's nothing to do but ..."
- **R-060** Texas 42 bot bidding, tried and not shipped: a bot reading a bot partner's bids with the bots' own bidding (would I have bid this in my partner's seat?), with or without the 70% rule between bot partners, tied the old bots in matches of two new bots against two old (best variant 50.1% of 4000 games, 95% interval 49.2-51.0%) and costs about 0.2 s a bid, so the bots keep today's reading and the 70% rule for every partner. The variants stay in git history (81448ba, c5c114e, 7b2e579) to match again _(changed 2026-12-03)_
  > "update the requirement"
- **R-062** Find a way to make the bots much better through thorough exploration and testing (prompted by a Texas 42 hand where the bot partner led into a suit nobody had shown instead of toward the suit its partner had thrown count from); a change ships only if bot matches show it plays better
  > "Do thorough exploration and testing to find a way to make the bots much better"

### Client

- **R-051** The hand-end card's tally marks lean only slightly (the slant on a phone was too drastic), and nothing on the team tabs and boxes is clipped at the left, right or bottom. _(clarified 2026-12-02)_
  > "A few issues. Slant of tally's looks too drastic on phone. We have clipping o the left right and bottom of the team objects"
- **R-052** Each team's colour is defined in one place and every part of the UI that shows a team's colour uses it, so changing it there changes it everywhere
  > "Team colors need to be reusable (change it one place to change everywhere)"
- **R-053** After R-051 and R-052, the remaining one-off UI pieces are made reusable: colours typed in by hand become shared colour definitions, and pieces built separately in each place (score boxes, seat tags, buttons' styles and the like) become shared components
  > "okay go ahead and note that we will need to handle the other one offs afterwards"
- **R-063** When a seat bids or passes, its bid space, the white outline together with the bid in it, animates to catch the player's attention: a pass makes it vibrate, at a pace that matches the bid's wiggle (fewer, slower shakes than the first version); a bid pops up off the table and does a cute 'look at me' wiggle, lively but not frantic, above everything near it (the LEAD box's outline never shows through it). The next bid is not shown until the animation has finished. Josh approved the look of the bid (2026-12-04). The mock-up recreates the game's real table components. Mock-up first for Josh to see. _(clarified 2026-12-04)_
  > "it looks good. now a few additional things: 1. the pass is now a little too fast compared to the wobble (maybe it does one too many shakes 2. next bid should not start until the animation has complete..."
- **R-064** When trump is named, the trump marker animates to show the trump that was selected: it pops up big in the middle of the table, wiggles to catch the eye like a bid, then glides down to its usual corner. Only the marker's square wiggles; the caption under it (TRUMP, Regular, Doubles catch doubles) rises and glides with it but stays level. Not on a game reopened or caught up; the first lead waits for it. Mock-up first for Josh to see. _(clarified 2026-12-04)_
  > "it doesn't look right. there is too much line spacing between the words. also when it comes up and wobbles, the text should not wobble"
- **R-065** The game calls the Nello contract 'Low' everywhere a player sees it: the bid ('Low', '2x Low'), the bid card's button, the doubles question and the rules settings. In a Low hand the trump marker says 'Low', and the caption under it says 'Regular' or 'Doubles catch doubles' instead of TRUMP, stacked and centred, the lines set close together. When the Low marker is shown as trump is named, that caption is hidden until the marker has settled in its corner, then fades in. Nel-O and Nello no longer appear. _(clarified 2026-12-04)_
  > "hide the regular/dcd text until it falls in place, then fade it in"

### Engine

- **R-018** TN51 and Moon rules decisions are the agent's call (Josh doesn't know these games); use the recommended answers in docs/PLAN-TN51-MOON.md and build them, TN51 first _(clarified 2026-11-29)_
  > "I don't know anything about Texas Moon or Tennessee 51 so you just handle it"

### General

- **R-054** Once trump is named the hand sorts itself, slowly enough to follow: trumps first, highest to lowest, then each other suit together with its double leading, and each tile turned so the suit it is sorted under is at the top. The player can also drag a tile sideways to move it in the hand; the others slide over, a tap still plays and a swipe up still trades. A drag after trump is named keeps that order until the next hand. Played tiles still leave their spot empty. _(clarified 2026-12-02)_
  > "the auto sort is a little too fast, and it should put the sorting suit at the top (flip the domino). also before you build that I want your perspective on how we could allow flipping the dominoes manu..."
- **R-055** A long press on one of your tiles, without moving it, lifts it up off the table and turns it end over end (the other end on top) right away, while it is still held. Once raised it can be moved along the hand like a drag; letting go puts it back down. A press that starts by moving is a drag and never turns the tile. _(changed 2026-12-02)_
  > "make the spin happen before I release instead. allow me to change the position of the domino once it is raised, just don't let me spin if I start by moving it"
- **R-058** Custom's dot colours to pick from include the Original dominoes' pip colours (one to seven), shown first
  > "Add the original domino colors in with the optional dots colors"

### Hand

- **R-057** On desktop a right click on one of your tiles turns it end over end (the other end on top) in place, one click per turn, with no lift.
  > "on desktop I want right click to rotate as well (just one click)."

### Handoff

- **R-039** The handoff docs tell John's agent how the app is hosted and what his hosting options are, including the relay he already has
  > "Claude code only is fine. Close the other gaps. His agent doesn't know anything about the hosting, so make sure that's included. He already has some render relay or something, so it should know what h..."

### Hosting

- **R-003** The multiplayer server is hosted on MINI as one of Josh's joshparrott.com apps.
  > "hosting on mini on joshparrott.com for now as one of my apps."
- **R-040** The server runs behind any host: a hosting service like Render, or Cloudflare Tunnel on a Raspberry Pi or John's own machine (listening address and proxy address header are settings; the app opens from its saved copy without a join code); the README documents each deploy option
  > "Make the updates so that the app accepts general server architecture and document options in the readme for deploying. He might use a service like render or he might use cloudflare and something like ..."

### Layout

- **R-021** On the installed iPhone app the table and the home screen stay inside the safe margins (nothing cut off at the bottom), and stay right after turning the phone sideways and back (nothing cut off at the top, BONES still there)
  > "There are layout problems. First two show clear violation of the save margin at the bottom. After changing layout to horizontal and back I get the issue in the third (cutting off at the top and bones ..."

### Multiplayer

- **R-001** Multiplayer works reliably: every player in a room sees the same game, start to finish.
  > "especially fix the multiplayer which is broken"
- **R-002** Multiplayer is server-client: the server owns rooms, seats, the deal, move checking, AI for empty or dropped seats, timeouts and scores; each phone gets only its own hand and is a thin client that animates server events; a dropped seat goes to AI and its player can reclaim it; one shared rules engine runs in browser and server.
  > "we are fixing multiplayer, we are changing how it will be served (your thin client etc. and everything you called out in the server-client plan is good)"
- **R-004** Multiplayer rooms use private join codes instead of the fixed public room list.
  > "yes private join codes"

### Process

- **R-005** Any change needed to fix the game is allowed, including removing or restructuring code, without per-item approval.
  > "we are fixing the game, you are free to make any changes needed."
- **R-020** The project is handed over to John, who manages the repo afterwards: no full Palladium and no reviews from our side; the handoff is a 'Palladium Lite' (checks that run without Palladium or Claude usage) plus project-specific guidelines for his agents, sized for a $20 Claude plan; built with Pallas (Palladium provides the Lite mode), and the handoff changes (unsubscribing from Palladium etc.) are made in a fork of the current repo, not in this one _(clarified 2026-11-30)_
  > "Yes coordinate with Pallas. I want you to make a fork of the current repo for these changes (unsubscribing etc."

### Rebuild

- **R-038** Retire the old app now: Josh has played the new Tennessee 51 and Texas Moon
  > "1 I played them and they seem fine."

### Rules

- **R-031** The Nel-O button is offered at every bid on the slider, not only at 42, whenever the existing 'Nello only when bidding' setting is on; no new Nello on/off setting _(clarified 2026-11-30)_
  > "Don't add a nello on/off setting. There is a setting that says nello only when bidding, which is what i was referring to by settings"
- **R-033** Nello can be played doubles-catch-doubles (doubles are their own suit) or regular; the bidder declares it after winning the bid and the table is told then; bots play both ways; also in Moon/TN51 where it fits naturally; built last, after telemetry is run and documented
  > "When going nil (nelo) you can go doubles catch doubles (doubles are their own suit) or regular (the way nelo works in 42 now). Implement this (along with bots understanding how to play the new way). T..."

### Server

- **R-028** Ending a game in the middle leaves no stray bot processes, including a hosted multiplayer game when the last person leaves
  > "Confirm ending games in the middle doesn't leave stray bot processes. Including if I host a multiplayer game and I'm the last person to leave."

### Sound

- **R-056** When you drag one of your tiles along the hand and another tile slides out of its way, the shuffle sound plays.
  > "When moving a domino and a domino moves out of the way play the Shuffle."
- **R-066** The win or lose music fades out when the player starts a new game or leaves to the menu
  > "deploy these changes along with fading the win/lose music out on new game or leave to menu"

### Testing

- **R-041** The browser end-to-end tests (online games on two phones, Texas 42 screens at each size) live in the repo under test/e2e and run with npm run e2e
  > "Make the updates so that the app accepts general server architecture and document options in the readme for deploying. He might use a service like render or he might use cloudflare and something like ..."

### Texas42

- **R-046** Texas 42 Nello ranking: a Nello bid has no point number (never '30 Nello' or '42 Nello'); it is just Nello. It beats every points bid, 42 included, and no points bid beats it. The first Nello is always 1 mark; its marks rise only from the bids before it, never by the bidder's choice: over a Nello only 2 marks (84 or a 2-mark Nello), and from any mark bid the next bid is exactly one mark more, Nello or not (a 3-mark Nello beats 84). _(clarified 2026-12-01)_
  > "hmm... I am realizing when I bid nello it says "30 nello" or "42 nello". that is not a real thing. there is nello which starts at 1 mark and can increase from there only based on previous bids. is tha..."

### Ui

- **R-008** Keep building on our own screens: fix John's recorded feedback (docs/JOHN-FEEDBACK.md) and Josh's to-dos on top of them; no full redesign to John's look for now _(changed 2026-11-29)_
  > "Fix these feedbacks along with the ones I gave you. Don't do a full redesign, for now we will build on our own work. Don't do the other game modes yet."
- **R-009** The current screens work on desktop and phone until the redesign: BONES drawer above the tiles, tiles in the right orientation, name tags fit their seat, and the trump marker as large as in John's game (modelled on his) _(clarified 2026-11-29)_
  > "Trump is still not large enough. Model after John's game"
- **R-010** On a phone held sideways the score boxes keep 'Team 1' / 'Team 2' on one line
  > "Yes mark it down as needing fixing"
- **R-011** The hand-end pop-up uses John's round-end layout, with our text size
  > "Use his round end pop up layout, but use our text size"
- **R-012** Sounds are timed exactly: each animation move carries its sound cue (start, landing, and each trick tile's clack as it drops into its cell in the trick history, R-037), scheduled on the Web Audio clock for the moment the tile lands, each sound started at its first audible sample, re-checked if the animation is cancelled or skipped; sounds preloaded and decoded through Web Audio, unlocked on the first tap; no audio library _(clarified 2026-12-02)_
  > "replace the trick taken with these tile sounds that lineup with Nguyen the dominoes come down individually into each of their correct spaces. Make sure you use the proper sound framework."
- **R-013** Menu, BONES and every pop-up like them close on a tap or click outside, through one shared object model for such layers, not one-off handlers
  > "Menu and bones pop ups (and any like them) need close on click outside (this needs a proper object model and not just one offs"
- **R-014** Changing screen orientation always lays the table out fully for the new shape; fixed by correct design, not patches
  > "Sometimes screen orientation change doesn't load the new properly (do not wackamole this, correct design only)"
- **R-015** In landscape the right panel's trick history goes back to the earlier arrangement (tiles lying sideways, as before R-015's change); the upright arrangement is worse _(changed 2026-11-29)_
  > "This is not what I meant about the fomioes organization. The other way is better Thant this."
- **R-016** The BONES drop-down is clearly visible against the table
  > "Bones drop down does not have good visibility"
- **R-017** The domino picker is implemented right after the current fixes, using the themes from John's repo (his presets, faces/textures, pip colours, pattern direction), with his fixed-preview rule _(clarified 2026-11-29)_
  > "yeah, you can implement the domino picker right after: Use the themes from his repo."
- **R-019** An in-game Game Settings sheet holds what a player may change during play, chosen by our judgment (we design games; John's list is not the guide)
  > "We make games John doesn't. Use your judgment for the game settings what belongs there and what doesn't"
- **R-022** In landscape the BONES drawer is much larger than the small box over the trick history
  > "Then bones should be much larger than this in horizontal view"
- **R-023** On an installed iPhone app the page's top edge fades from the status bar's colour into the screen's gradient (home and game), so there is no hard line under the status bar.
  > "Any way to get the top bar to match these gradients? ... Yeah let's try the fade"
- **R-024** Highlight trumps is an option in Game Settings (on by default); when on, trump tiles show the stronger mark only (white face plus a gold edge), when off every tile looks alike.
  > "What's with the different shade of these two dominoes? ... Make it an option and only show stronger."
- **R-025** When a trick is taken, its dominoes leave the table toward the seat that won it, then drop into their place in the trick history from above; built as one reusable motion framework (any game, any tile move), not a one-off
  > "Also, as a framework for how dominoes go front table to the log (or whatever we call it), have the domines leav toward the player that one the trick, then drop in place from top. Don't one off this. M..."
- **R-026** The TN51 bid pop-up must not cover seat tags, tiles or its own slider thumb
  > "This is a problem with tn51 pop up"
- **R-027** Bids sit in outlined slots where the dominoes go during play; the slots stay during play and the winning bid stays in its slot; same design in every game
  > "On 42 the bids should be in the slots the dominoes fit during play. Also the winning bid should stay in that cutout during play (and the cutouts should stay). Same design for the other games"
- **R-029** The game start settings sit behind a game settings button instead of being shown by default
  > "Move all the game start settings into a game settings button instead of showing it by default"
- **R-030** The popup drawers on the menu (new game and game settings) close with a swipe down that follows the finger, not an instant snap
  > "Pop up draws on menu for new game and game settings need swipe down close control (it should move with finger, not instant snapping)"
- **R-032** A won trick moves all the way to the trick winner, pauses, then goes into place; the pause follows fast/normal speed
  > "When trick goes toward the winner of the trick, it should too the trick all the way to the winner, pause then go into place (account for how long to pause based on fast/normal mode as well)"
- **R-034** No stray line across the dominoes on desktop
  > "sometimes there is this line across the domineos on desktop"
- **R-035** BONES is smaller on desktop and sideways, about 75% of its current size
  > "desktop bones is too big. also too big on horizontal (porbably needs to just be 75% its current size)"
- **R-036** A declared Nel-O doesn't show a Choose trump screen with a lone Nel-O button; it goes straight to the doubles question
  > "playing nel-o has an initial screen that says "choose trump" with a button that says Nel-O. clicking that takes me to the doubles question. the choose trump and nelo button make no sense"
- **R-037** When a trick goes to the trick history, each of its tiles plays a landing clack (the two clacks taking turns) at the moment it drops into its own cell, instead of the one trick-collected sound. _(changed 2026-12-02)_
  > "replace the trick taken with these tile sounds that lineup with Nguyen the dominoes come down individually into each of their correct spaces. Make sure you use the proper sound framework."
- **R-044** Refreshing the site must not stutter or block buttons while the home starburst plays, on desktop as well as phone; Josh sees the stutter on desktop, phone seems fine. _(clarified 2026-12-01)_
  > "it actually seems fine on phone, it's desktop that is stuttering"
- **R-045** The Nel-O button on the bid card is never blocked while a Nello may be bid: with the slider under the high bid it bids Nello at the lowest legal level.
  > "also nelo is blocked when the bid is below the high bid. nelo shouldn't ever be blocked"
- **R-047** The bid card never shows a scroll bar when its content fits (on desktop it showed one that scrolled only a few pixels).
  > "see screenshot from desktop where this scroll bar does nothing (scrolls a few pixels)"
- **R-048** The lead and trump shown during play, and the trump choices on the trump selection screen, are drawn in the domino style the player has selected. _(clarified 2026-12-01)_
  > "I assume the R-048 will also apply to trump selection. just make sure it does"
- **R-061** The BONES drawer lays out the set as in John's game: the doubles across the top row, highest first, and under each double that suit's tiles in trump order, down the column and then right along its row (an L), so each suit reads highest to lowest. Once trump is named, trump tiles in the drawer are highlighted like trumps in the hand (following the Highlight trumps option, R-024)
  > "then do the bones drawer fix [relayed from his brother: "The idea was the top row was all of the doubles, and then you follow the top row down until it gets to an elbow and then to the right, so it's ..."
