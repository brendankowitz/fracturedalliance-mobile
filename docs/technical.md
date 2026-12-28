# Technical notes

How the game in [the functional design](functional-design.md) is built.

## What the desktop game tells us

Checked on 23 December 2026 against `fracturedalliance-game` at `2b3c1d9`.

**It is in good technical health.** Typecheck and the production build pass, and so do the tests in the six packages checked: web app 134, `fab-sim` 166, `fab-content` 17, `fab-ai` 5, `sim-adapter` 4.

**It does not suit a phone.** At 390 x 844 the build list and side rail cover the asteroid completely. All 104 controls measured after launch were under 44 px tall, and 26 ran off the side.

**Its opponents do not play.** I ran the live simulation with nobody at the controls:

- On three seeds, over 200 game days, no rival claimed a second asteroid.
- On the seed logged in detail, all five rivals went into debt by day 50, and none owned a ship on day 150.
- Four of them asked for a ship more than 1,500 times each. No ship was ever built.
- The untouched player colony was still standing on day 200, with 24,200 of its 25,000 credits.

**Peace treaties do nothing.** The repository's own diplomacy notes found this, and the AI's attack code still never looks at treaties.

**Scenario cards only set the seed and difficulty.** The chosen scenario never reaches the simulation.

**The pace is a desktop pace.** One game day takes one real minute, so a basic mine takes four minutes to build.

### What we carry over

| Keep | Leave |
|---|---|
| The world, the rival factions and their temperaments (two renamed) | 45 building types. We start with 12 |
| Seeded, fixed-step simulation with commands in and snapshots out | The simulation code. It models a long 4X match |
| The isometric rock with craters and seams | The utility AI, which bankrupts itself |
| Asteroid engines and ramming | Desktop panels, tabs and function keys |

The mobile game gets a new, smaller simulation. Porting the old one would mean rebalancing and repairing it for a match length it was not built for.

## How the art is made

The 1996 game rendered 3D models to sprites. We do the same, with the models written in Python.

```
tools/models/forge.py       materials, shapes, light and camera
tools/models/buildings.py   the 14 buildings and the scaffold
tools/models/ships.py       hulls, warheads, engine bell
tools/models/rock.py        terrain, ore seams, loose rocks
tools/models/hulls.py       the ships of both sides, and the missiles in flight
tools/models/lands.py       the rivals' rocks and the Tribunal
tools/models/maprocks.py    rocks as the belt map shows them
tools/models/faces.py       the three ambassadors, Odo with a blanket, and Wren
tools/models/captains.py    the six captains
tools/models/figures.py     the pieces that let them all blink, look about and move
tools/models/finds.py       ten scenes that scouts turn up
tools/models/scenes.py      the Elder's halls in the dark, and the lamps of the three short scenes
tools/models/icons.py       pictures for the buttons
tools/models/fx.py          fire, smoke, exhaust, sky and console metal
tools/models/pack.py        trims, adds bloom to lamps, writes the small files
```

`turn.py` renders everything that aims or flies at 24 headings with the light held still. Turrets get 72, because they turn slowly on the spot, where bigger steps show. The hauler has a second sheet for coming in and leaving, with a picture for every 2.5 degrees of that curve. Turning a finished picture would turn its shadows too.

`bake-all.sh` renders them with Blender's Cycles engine to transparent sprites. The game loads only the images, so **neither the app nor its players need Blender**. Changing a model means editing a few lines and baking again.

All the art is about 8.2 MB, and the limit is 9. A screen loads only what it shows. `pack.py` refuses a sheet or an icon whose glow or shadow is cut off by its edge.

On the phone a frame is one rock image, about 30 building sprites and some effects. That should be light work, but it has **not yet been measured on a device**.

The engines on the home rock are part of its model, so the cliff holds them and the light agrees. `rock.py` prints where their nozzles are, and `src/render/Flight.ts` puts the flames there.

## Technology

The same stack as Body Defense: TypeScript, PixiJS 8, React and Capacitor for iOS, with the web build playable from a link.

| Layer | Rule |
|---|---|
| `src/game` | The simulation. Pure, seeded, fixed step. No browser access |
| `src/render` | PixiJS. Reads the simulation, never changes it |
| `src/app` | The console: React over the canvas |
| `tools/models` | The art, run by hand. Its output is committed |
| `tools/sounds` | The noises, run by hand. Only the pack of them is committed |

Code is copied freely from Body Defense, with its owner's agreement: the fixed-step loop, random numbers, sound engine, layer rules and CI.

### How the game code is laid out

| File | Job |
|---|---|
| `src/game/content.ts` | Every cost, need and date that is the same for everyone |
| `src/game/rules.ts` | The numbers a captain, a blueprint or a local condition changes, worked out once when a game starts |
| `src/game/contracts.ts`, `goal.ts` | The contracts as data, and how far along a goal is |
| `src/game/systems.ts` | The systems in the order they take their turn. Each is one file with its own part of the state, commands and events |
| `src/game/step.ts` | The only two ways the game moves on: a command, or one tick |
| `src/game/raid.ts`, `hulls.ts` | Ships over a rock, whom turrets shoot at, and rounds in the air, and what each hull can take |
| `src/game/turrets.ts`, `plans.ts` | Every number of each kind of turret, and the plans that have to be ordered for some. They land by the clock in `trade.ts` |
| `src/game/belt.ts`, `journeys.ts`, `rival.ts` | The map of rocks, whatever flies between them, and the rivals' colonies |
| `src/game/shapes.ts` | The six shapes a belt can have, and how each is dealt |
| `src/game/freight.ts`, `seeker.ts` | Freighters and those who rob them, and Uncle Odo looking for a rock of his own |
| `src/game/quick.ts` | The open belt: what each hauler asks for, and the gifts, visitors and raids between them |
| `src/game/crisis.ts` | What threatens everyone late in the open belt. The seed picks the recall, the great tide or the caretakers, and a round from before the caretakers keeps what its seed gave it then. Here are the warning, the truce, the three waves of the recall, and what is left when it is over |
| `src/game/tide.ts` | The great tide: how far it pulls, what engines and ember do against it, and the forecast that the advice goes by |
| `src/game/care.ts`, `glue.ts` | The caretakers: the flags they put up, what they glue, and who talks them out of it. `glue.ts` is what others have to know of it |
| `src/game/code.ts` | Belt codes, and the belt of the day |
| `src/game/finds.ts` | What Late Fee comes across, and what follows from a choice |
| `src/game/carry.ts` | What goes with you from one contract to the next |
| `src/render/Board.ts` | Draws the rock from the state |
| `src/render/Postcard.ts` | The picture of a finished round, drawn on the phone and sent nowhere |
| `src/render/Map.ts`, `mapLayout.ts` | Draws the belt, and finds room for its names |
| `src/render/paths.ts` | How the hauler and the gunship come and go, always nose first |
| `src/render/Comings.ts` | Lets the hauler fade from one place to another when something changes its way, so that it never jumps |
| `src/app/Session.ts` | One contract: the clock, and what the player is holding |
| `src/app/Game.ts` | Screens, saves and sound |
| `src/app/flight.ts`, `src/render/Flight.ts` | The way to each new place: its beacons, who goes by, and what is said |
| `src/app/scenes.ts`, `src/render/scenes` | The three short scenes of the story: when each is due and what is written over it, and how it is drawn. `Told.ts` shows any of them |
| `src/app/offline.ts`, `src/offline` | The page's side of the service worker, and the worker |
| `src/app/install.ts` | Whether the game can go on the home screen, and how |
| `src/render/pace.ts` | How finely a slow phone draws |
| `src/app/views` | One file for each button under the thumb |
| `src/app/tells` | What each system says, sounds like and advises |
| `src/app/money.ts` | Why the credits go up or down, in words. Its figures come from `daily` in `src/game/colony.ts`, which the rules pay by, and from `src/game/takings.ts`, which loads the next hauler in a copy |
| `src/app/story` | When each call in `src/story` comes, and what a reply does |
| `src/story` | Every word people say, as plain data. What lies directly in it is the story the game was released with, and whatever both have in common, such as the captains and the finds |
| `src/story/tale`, `src/app/story/tale`, `src/game/tale.ts` | The story of every new charter: its words, when its calls come, and what it keeps in the save. `src/app/story/told.ts` fetches the words |
| `src/game/rescue.ts`, `storm.ts`, `approach.ts`, `joining.ts` | Fetching Odo, the way into the court, and two rocks becoming one place |
| `src/game/harbour.ts`, `line.ts`, `push.ts` | The last contract: the harbour, the call that is held open, and the harbour pushed in |
| `src/game/patches.ts`, `owned.ts` | The two open belts after the story, one for each ending |
| `src/app/components/glass` | Calls on a pane of glass over the rock |
| `src/app/audio/speech.ts` | Recorded voices, for the lines that have one |
| `src/app/audio/sounds.ts`, `synth.ts` | The noises: out of the pack, or made on the spot for as long as it is not there |
| `src/progress/profile.ts` | Licences, what was found, and saves. An app can pass in its own store |
| `src/progress/address.ts`, `src/app/join/place.ts` | Addresses for developers, to look at any place in the story without playing up to it |
| `src/progress/check.ts` | Checks every field of a save, fills in what is new and drops a run it cannot trust |

A day is 180 ticks of a thirtieth of a second. The game saves every day, and when it is put away. Saves are at version 4, under the key `fractured-alliance.profile.2`, which has kept its name from version 2. Versions 2 and 3 are still read. Version 3 has the same fields as version 2, and version 4 adds which story a charter is played in (`tale`, null for the one that the game was released with), what its choices have settled, and its best days. Every charter that begins now is of the new story. One that was under way stays in the old story to its end, and so its words, its contracts and its three endings are still in the game. Each new number is there so that a window with an older game leaves the save alone. A version 1 save is read once and left as it was, and a save from a newer game is never written over.

The game was called *Fractured Alliance* until December 2026. The keys and the caches that phones already hold keep `fractured-alliance` in their names, because renaming them would lose people's saves and leave old caches behind. The repository and its address have not changed either. The Chelk are still `kryll` in the code, because saves use that word too.

Two tabs share one save. Before a tab changes or writes anything, it takes in what the other one has saved. The charter that is further on goes on, with everything in it, plans too. If neither is, the save wins over the tab, except for a contract or a belt that is open there. So a tab that only shows its title never undoes anything, and if both play the same contract, the last to save wins. What is kept for ever, such as plates, endings and best days, is joined.

### Words and voices

The words of the new story are 99 kB, 33 kB zipped, and the title does not wait for them. They are fetched when something first needs them: a charter that goes on, a new one, the archive, or one of the two belts after the story. If they do not come, a screen says so and offers to try again, and the save is not touched. Whoever plays without a net has them with the rest of the game.

**Voices are optional, and the text always stays.** Every line of the key scenes has a lasting name, such as `sos-dead`. If `design/voices` holds an `.mp3` of that name, it is heard when the line comes up. If it does not, or the file is late, broken or turned off under "Voices", the line is only read, and nothing waits for it. `tests/lint/voices.test.ts` checks the files that are there. All 201 lines have one, 7.3 MB together, and the limit is 8. They are fetched when somebody speaks and are not kept on the phone, so without a net the lines are only read. Never rename a line that has a name.

### Music

`src/app/audio/music.ts` decides what plays, frame by frame, and `design/music` holds the four pieces, 4 MB together. The title theme begins with the first touch, because no browser lets a page make a sound before that, and goes on into whatever comes next. A minute of quiet follows, then the two calm pieces in turn with a minute between them. The one for a fight begins when raiders are over a rock of ours, at most every four minutes, and dies away a few seconds after the last of them has gone. Scenes with voices of their own, the harbour among them, have no music, and it steps back whenever somebody speaks. "Music" in the settings goes with "Sound" until it is set. A piece is fetched when it is due and not kept with the game, so without a net there is none.

### Noises

Every noise is rendered by `tools/sounds` with numpy alone: `dsp.py` has what they are built from, `cues.py` how each is made and how loud it is, `make.py` writes them as mp3 to `design/sounds/rendered`, which git leaves out, and `check.py` measures and draws them. Each has a seed of its own, so the same code gives the same sound. What is heard most has three or four takes, and the same one never comes twice in a row.

`pack.py <folder...>` puts them into `design/sounds/effects.pack`, 0.7 MB, and the limit is 1.2. It takes any number of folders, and whatever a later one has of a cue replaces what an earlier one had. The pack is "AAFX", the length of its index, the index as JSON, and then every mp3 end to end.

The game fetches the pack once, with the first tap when the sound is on, and decodes three noises at a time, the likeliest first. Decoded, all of them take about 13 MB. Until a noise is there, or if the pack is missing or broken, its recipe in `synth.ts` is played instead. If something else comes in its place, such as a wifi's sign-in page, it is asked for up to three times. They are mp3 because that is what Safari, Chrome and Firefox all decode. An mp3 begins with a moment of silence, which the game skips wherever the browser has not. `roar` and `grind` go round without a seam, and the game cuts each breath out of them, so that they never stop at any pitch.

### Short scenes

Three scenes of 13 to 14 seconds are drawn live, from the game's own models. They are no films, so they weigh 100 kB together, are as sharp as the phone, and play without a net. Each is one file in `src/render/scenes` that draws any moment `age` from nothing but that number, so a scene that was stopped goes on where it was: it stands still while the page is hidden, the phone lies on its side or the graphics are gone.

`tools/models/scenes.py` bakes a thing once in the dark, and then once for each group of its lamps with no other light. `pack.py` puts those pictures of light into one file, `*-lamps.webp`, with their places in `lamps.json`, and `Lamps.ts` lays them over the dark one. So a lamp that goes on in the game lights up the real stone around it.

`src/app/scenes.ts` decides when each is due. What was seen is kept in the save with the calls that were heard, under `captain-scene-`, which lasts for the charter. `captain-has-scenes` marks every charter signed since there are scenes, because in an older one nobody knows what a try that is over has shown. What was seen is written before the scene begins, so whoever leaves in the middle comes back to what follows it. The halls count as past once Odo has called about them, and in an older charter from that day on. A scene whose pictures do not come within 4 seconds is left out.

### Looking at one place

These addresses are for developers. None of them touches the player's save.

| At the end of the address | Shows |
|---|---|
| `?tale=6` | The new story from that contract on, in a save of its own. `&vex=stormed`, `&elder=pushed`, `&burned=1,3` and `&by=3b,5b` say what came before |
| `?join`, `?join=pushed` | Two rocks becoming one. With `-after`, what comes after it |
| `?join=dock-gate`, `dock-line`, `dock`, `dock-open`, `dock-over` | The gate of the last contract, its two last acts, and how each leaves it |
| `?glass=vex` | A call on the glass, by a caller's name or the id of any call |
| `?rescue` | The rescue flight. With `=seen`, it can be skipped |
| `?scene=opening`, `halls`, `odo` | One of the three short scenes, and then the title. With `&calm`, as it is with less movement |

### Balance

`tests/balance` plays whole contracts with a scripted player on six different rocks:

| Player | Contract 1 | Contract 2 |
|---|---|---|
| Only builds mines | Loses all | – |
| Grows a colony, no turrets | Wins all, around day 80 | Loses all |
| Grows a colony, with pop guns | – | Wins all, around day 104 |

The table is of the first two contracts, which are the same in both stories.

Contract 3, "Unclaimed", is played on 88 belts in each of its conditions. Someone who scouts and settles soon wins them all by day 110 of 130, and someone who never opens the map wins none.

The third contract is also played with every captain, blueprint and sky, on one belt of each shape. All of those are won.

Under the blueprint "Deep veins" the last seam of each ore does not run dry. It goes on at the usual pace (`src/game/colony.ts`). This also changes contracts 3b and 4: without it, one charter in forty had no ore left for its orders.

The open belt is played by people with different habits, on 36 belts each. Rounds are timed at normal speed:

| Player | Haulers filled | Minutes |
|---|---|---|
| Digs, and buys deep drills | 10.3 | 13.3 |
| A bit of each | 8.8 | 12.2 |
| Fights, and lives off wrecks | 8.5 | 12.0 |
| Lets rooms, and buys from Odo | 8.4 | 11.9 |
| Buys all that Odo has | 7.7 | 11.3 |
| Never repairs or looks after anyone | 5.4 | 8.2 |

The two belts after the story are played on 24 seeds each (`tests/balance/scenarios.ts`), in haulers seen off. One takes about a minute at normal speed:

| Belt | Player | Shortest | Middle | Longest |
|---|---|---|---|---|
| All yours | Pays them to stay for as long as there is money | 15 | 18 | 20 |
| All yours | Closes what they are tired of | 12 | 16 | 22 |
| All yours | Whichever is cheaper this time | 22 | 25 | 29 |
| All yours | Closes everything first, and pays only for the last few | 20 | 26 | 37 |
| All yours | Never pays, and sends whoever it can free to every light | 26 | 32 | 39 |
| All yours | Does neither | 7 | 9 | 11 |

What they want for staying grows by 16% with every hauler, whether anybody was paid or not. When it only grew with each payment, whoever saved it all up for the last few people lasted for up to 79 haulers. The lights bring one person fewer for every six haulers, but always somebody. When they brought as many as at the start, whoever went to every one of them lasted for up to 60. In patches a careful player lasts 20 to 25 minutes in the middle of the belts, and a careless one less than 12.

After hauler 7 (5 on the long drift) a crisis is announced, and it arrives before hauler 9 (7) leaves. A third of the belts get the recall, a third the great tide, and a third the caretakers. Losing costs one miss, and never the last one. Holding forgives a miss, or counts as a full hauler when there is none, and the next two haulers ask for a third less.

In the same belt with the same player, holding the recall or the tide is worth 1.0 to 1.8 haulers more than losing. Against the caretakers it is 0.6 to 1.3. The table shows how many more somebody fills who gets ready for it than the same player who does nothing, on 72 belts each (60 for the caretakers), give or take 0.15:

| Player | Recall | Great tide | Caretakers |
|---|---|---|---|
| Digs, and buys deep drills | 1.0 | 1.1 | 1.1 |
| Lets rooms, and buys from Odo | 0.4 | 0.6 | 0.8 |
| A bit of each | -0.1 | 0.7 | 0.7 |
| Fights, and lives off wrecks | 0.0 | 0.6 | 0.3 |
| Buys all that Odo has | 0.2 | 0.4 | 0.3 |

Those who fight, or do a bit of each, have turrets anyway, and hold the recall in more than half of their belts without any warning. So getting ready adds little for them.

**The recall.** Of those who add turrets and a shield once they are warned and go for the closing ship, about 8 in 10 shoot it down, and about 7 in 10 of those who had few turrets before. Of those with few turrets who change nothing, hardly anybody does. The red alert decides it: with three twin turrets nobody held it without one on 25 belts, and 16 did with one. With six pop guns it was none and 12. Marking the closing ship makes no difference that can be measured.

**The great tide.** It pulls for ten days, and twice as hard on three of them. An engine costs 150 here instead of 600, and burns half an ember a day, or one with Burn on. Of those who build one and follow the advice, about 8 in 10 hold, and most of the others never had the money, the power or the worker for it. Nobody holds without an engine, or with one engine and without Burn. Two engines hold without Burn. When an engine comes so late that even Burn is not enough, the advice asks for one more: that came up in 12 of 360 belts, and 3 of them were held by building it, and none without.

**The caretakers.** They stay for ten days, put up a flag a day, and four a day on three of them. A day after the flag comes the glue, and we are lost once six buildings are glued. They never pick the command centre, nor anything without which somebody would go short of air, water or a bed. So a colony with fewer than six buildings to spare holds by itself. Whoever has no job talks to them, with six people that a friend lends us: a flag takes one person eight and a half days, and glue twelve. All out sends everybody and stops the mines. Of those who follow the advice about 8 in 10 hold. Of those who never go all out it is about 1 in 13 (29 of 378 belts, with all five careful players), and half of these let rooms and have many people without a job. Three pieces of advice were weighed on 60 belts for each player:

- "Tap All out" decides it. Without it nearly everybody loses.
- "Tap All out again", once no flag is left, gives whoever digs half a hauler more, and the others nothing they could notice.
- "Make room for more people" is not given. It holds a few more belts, but the money is missed elsewhere, so nobody fills more haulers for it. Housing at half the price and twice as many people on each hauler did not change that.

What has a flag or glue on it can be neither scrapped nor upgraded. Otherwise nobody would have to talk: whoever scrapped the cheapest building with a flag whenever they fell behind held all of 274 belts, and filled 0.2 to 0.4 haulers more than by following the advice.

"Flattens up to" on the barrage card is counted with nothing shot down, so a barrage nearly always does that or less. In 2,500 test barrages one did one building more: a scatter hits whatever still stands beside it, and a missile lost before it had left more standing.

### Without a net

`src/offline/worker.ts` is the service worker. The build writes it to `sw.js` and puts in the list of every file of the release, each with its hash: the pack of noises too, but no voices. There is none in `vite dev`, nor in an app wrapped with Capacitor.

- **Once the title is up**, it fetches the whole game, three files at a time and at low priority. Only when every file is there and matches its hash does it go to work.
- **Each release has its own cache**, and a page only gets files of one release. `index.html` comes from the cache too. One fetched from the net could belong to a later release, and an older game would then find a newer save the next time there is no net.
- **A new release** is looked for at every start, and each hour in a game that stays open. Only what has changed is fetched. It takes over when the game has been closed everywhere, or when the player taps "A new version is ready" on the title. It never reloads a game being played.
- **The page knows its release** from a tag that the build writes, and a waiting worker is asked for its own. So nothing is announced when they are the same, as after a release was taken back.
- **While it takes over**, the screen is covered. If the browser has not let go of the old worker after ten seconds, the new release is fetched from the net, as "Try again" does.
- **Old caches go** at the next start, unless another window is open or another release is waiting or arriving. A file that the phone has lost is fetched again then.
- **A net that goes away** leaves what has arrived, and the next visit fetches the rest. A full phone keeps nothing. Without a worker, as in some private windows, the game loads as any page does. If the phone's storage has not answered after three seconds, the net is asked as well.

`sw.js` must never vanish from the site. A phone that finds none keeps the worker it has, and with it the old game. So whoever goes back to a build from before there was a worker must publish a `RETIRED` `sw.js` beside it.

If a published worker is ever broken:

1. Set `RETIRED` in `worker.ts` to `true` and publish. Every phone looks for a new worker when the game starts. This one deletes the caches and takes itself away, and the start after that comes from the net.
2. Somebody who cannot wait can open the game's address with `?fresh` at the end.

Neither touches the save, which is not in the cache.

If a published release breaks, "Try again" gets past it. It asks the net for the page, and only if that answers does it drop the worker and the caches and load the newest release. The code is in `index.html`, so it also works when the game's own code fails before it shows anything. Only when the newest release has broken too does the game offer to clear the save.

Some browsers never ask twice for a file of the game that failed. So when a part of the story does not come, "Try again" starts the page afresh if the net is there, and leads back to where the player was. A net that failed is never taken for a release that broke.

`?fresh` cannot help:

- without a net, or behind a wifi's sign-in page. Then it changes nothing, and the kept game starts;
- when the worker is so broken that it fails or hangs on every request. The page with `?fresh` then never arrives. Publish a `RETIRED` worker, or clear the site's data in the browser, which also clears the save;
- when the save is what breaks the game;
- in another browser, or the game on the home screen of an iPhone, which keeps its own copy. "Try again" works there.

### On the phone

| What happens | What the game does |
|---|---|
| A call, a locked screen, another app | Pauses, saves, stops drawing and stops the sound |
| Back again, also hours later | Stays paused. After a minute away the sound is made anew at the first touch, because an iPhone's old one may stay silent |
| Headphones plugged in or pulled out | Pauses, saves and is silent until the next touch |
| The switch on the side of an iPhone | Silences the game, as it does any other |
| Paused, or a menu open | Draws 30 times a second |
| Too slow for 45 frames a second | Draws the picture coarser, at 80% and then 65%. The panels stay sharp. If that is no help it goes back and tries once more later, and it never changes more than a few times (`src/render/pace.ts`) |

### Speed

`npx playwright test -c tools/measure.config.ts` builds the game and plays nine recorded scenes with the processor slowed four and six times. It prints the work in each frame (the middle one and the 95th of a hundred), the orders to the graphics chip, and the memory for textures and for JavaScript, also after ten minutes. `SCENES='raid|map'` picks some, `MINUTES=1` is quicker, and `PORT` moves the server.

It measures the processor only. A browser without a screen draws in software, so what the graphics chip needs has to be seen on a phone. The times also swing by half on a busy machine. Compare two versions one after the other, and trust the draws and the memory first.

| | Budget | Title | Rock | Raid of 6 | Map | Late belt | Trade | Battle, 6 to 6 | 18 missiles leave | They land |
|---|---|---|---|---|---|---|---|---|---|---|
| 95th frame at 4x, ms | 16 | 7 | 4 | 9 | 15 | 9 | 11 | 8 | 15 | 10 |
| 95th frame at 6x, ms | 33 | 7 | 5 | 14 | 19 | 10 | 17 | 13 | 18 | 15 |
| Draws, 95th frame | 30 | 14 | 4 | 4 | 25 | 8 | 8 | 4 | 8 | 4 |
| Textures, MB | 50 | 36 | 34 | 29 | 43 | 44 | 34 | 46 | 43 | 53 |
| JavaScript, MB | 12 | 7 | 7 | 9 | 9 | 8 | 8 | 9 | 9 | 10 |

The raid and the three scenes of the war were measured later than the rest, and their times are the best of a few runs on a busy machine.

The sheets for a fight are fetched long before one, but the hauler, the gunship, the warheads and turrets that nobody has built yet are only given to the graphics chip when they are due (`src/render/needed.ts`). For up to a minute after a barrage has landed, both rocks and the hauler are held at once, which is the 53 MB.

Ten minutes of play add up to 2 MB of JavaScript. Pixi takes a texture off the graphics chip when nothing has shown it for a minute, so the rock's are still there just after the map opens. The largest are a kind of turret (10.8 MB each), the hauler (9.5), a sky (5.3), the rock (4.1) and the raiders (3.9). Smoothing the edges of lines costs roughly another 30 MB on top, by reckoning and not by measuring. Without it the beacons and the dotted ways have visible steps.

### Publishing

`vite build` writes a site with relative links, so one build runs from GitHub Pages, a preview or inside an app. `deploy-pages.yml` publishes every push to `main`. It needs **Settings, Pages, Source: GitHub Actions** turned on once.
