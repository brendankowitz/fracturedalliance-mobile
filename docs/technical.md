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
tools/models/buildings.py   the 13 buildings and the scaffold
tools/models/ships.py       hulls, warheads, engine bell
tools/models/rock.py        terrain, ore seams, loose rocks
tools/models/hulls.py       the ships of both sides, and the missiles in flight
tools/models/lands.py       the rivals' rocks and the Tribunal
tools/models/maprocks.py    rocks as the belt map shows them
tools/models/faces.py       the three ambassadors
tools/models/captains.py    the six captains
tools/models/figures.py     the pieces that let those nine blink, look about and move
tools/models/finds.py       ten scenes that scouts turn up
tools/models/icons.py       pictures for the buttons
tools/models/fx.py          fire, smoke, exhaust, sky and console metal
tools/models/pack.py        trims, adds bloom to lamps, writes the small files
```

`turn.py` renders everything that aims or flies at 24 headings with the light held still. Turning a finished picture would turn its shadows too.

`bake-all.sh` renders them with Blender's Cycles engine to transparent sprites. The game loads only the images, so **neither the app nor its players need Blender**. Changing a model means editing a few lines and baking again.

All the art is about 6.2 MB, and the limit is 7. A screen loads only what it shows. `pack.py` refuses a sheet or an icon whose glow or shadow is cut off by its edge.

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

Code is copied freely from Body Defense, with its owner's agreement: the fixed-step loop, random numbers, sound engine, layer rules and CI.

### How the game code is laid out

| File | Job |
|---|---|
| `src/game/content.ts` | Every cost, need and date that is the same for everyone |
| `src/game/rules.ts` | The numbers a captain, a blueprint or a local condition changes, worked out once when a game starts |
| `src/game/contracts.ts`, `goal.ts` | The contracts as data, and how far along a goal is |
| `src/game/systems.ts` | The systems in the order they take their turn. Each is one file with its own part of the state, commands and events |
| `src/game/step.ts` | The only two ways the game moves on: a command, or one tick |
| `src/game/raid.ts`, `hulls.ts` | Ships over a rock, turrets and rounds in the air, and what each hull can take |
| `src/game/belt.ts`, `journeys.ts`, `rival.ts` | The map of rocks, whatever flies between them, and the rivals' colonies |
| `src/game/shapes.ts` | The six shapes a belt can have, and how each is dealt |
| `src/game/freight.ts`, `seeker.ts` | Freighters and those who rob them, and Uncle Odo looking for a rock of his own |
| `src/game/quick.ts` | The open belt: what each hauler asks for, and the gifts, visitors and raids between them |
| `src/game/code.ts` | Belt codes, and the belt of the day |
| `src/game/finds.ts` | What Late Fee comes across, and what follows from a choice |
| `src/game/carry.ts` | What goes with you from one contract to the next |
| `src/render/Board.ts` | Draws the rock from the state |
| `src/render/Postcard.ts` | The picture of a finished round, drawn on the phone and sent nowhere |
| `src/render/Map.ts`, `mapLayout.ts` | Draws the belt, and finds room for its names |
| `src/render/paths.ts` | How the hauler and the gunship come and go, always nose first |
| `src/app/Session.ts` | One contract: the clock, and what the player is holding |
| `src/app/Game.ts` | Screens, saves and sound |
| `src/app/flight.ts`, `src/render/Flight.ts` | The way to each new place: its beacons, who goes by, and what is said |
| `src/app/views` | One file for each button under the thumb |
| `src/app/tells` | What each system says, sounds like and advises |
| `src/app/story` | When each call in `src/story` comes, and what a reply does |
| `src/story` | Every word people say, as plain data |
| `src/progress/profile.ts` | Licences, plates and saves. An app can pass in its own store |
| `src/progress/check.ts` | Checks every field of a save, fills in what is new and drops a run it cannot trust |

A day is 180 ticks of a thirtieth of a second. The game saves every day, and when it is put away. Saves are at version 2, under the key `fractured-alliance.profile.2`. A version 1 save is read once and left as it was, and a save from a newer game is never written over.

### Balance

`tests/balance` plays whole contracts with a scripted player on six different rocks:

| Player | Contract 1 | Contract 2 |
|---|---|---|
| Only builds mines | Loses all | – |
| Grows a colony, no turrets | Wins all, around day 80 | Loses all |
| Grows a colony, with turrets | – | Wins all, around day 107 |

Contract 3, "Unclaimed", is played on 88 belts in each of its conditions. Someone who scouts and settles soon wins them all by day 110 of 130, and someone who never opens the map wins none.

The third contract is also played with every captain, blueprint and sky, on one belt of each shape. All of those are won.

The open belt is played by people with different habits, on 36 belts each. Rounds are timed at normal speed:

| Player | Haulers filled | Minutes |
|---|---|---|
| Digs, and buys deep drills | 9.1 | 12.7 |
| A bit of each | 8.6 | 12.1 |
| Fights, and lives off wrecks | 8.2 | 11.7 |
| Lets rooms, and buys from Odo | 7.7 | 11.2 |
| Buys all that Odo has | 7.1 | 10.6 |
| Never repairs or looks after anyone | 5.3 | 8.2 |

### Publishing

`vite build` writes a site with relative links, so one build runs from GitHub Pages, a preview or inside an app. `deploy-pages.yml` publishes every push to `main`. It needs **Settings, Pages, Source: GitHub Actions** turned on once.
