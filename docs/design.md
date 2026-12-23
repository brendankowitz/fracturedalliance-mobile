# Fractured Alliance mobile: game design

Status: proposed, 23 December 2026. The screens and two playable sketches are in `design/prototype`.

![The colony, the scanner, ship fitting, the transporter, the neighbours, a call, a barrage, a battle, a ramming run and a win](screens.jpg)

## The game in one paragraph

You run a mining charter in a lawless asteroid belt. Each contract drops you on a rock for 10 to 20 minutes. You scan the belt, dig ore, sell it to passing transporters, fit out a fleet, and deal with rivals who call, threaten and cheat. When talking fails you rain missiles on their colony, meet their fleet above yours, or bolt engines to your own rock and ram them. It is played upright, with one thumb.

## Decisions already made

| Question | Answer |
|---|---|
| Shape | A charter of short contracts, with progress carried between them |
| First version | Building, raids and turrets, trading, diplomacy, flying the rock, fleets, missile barrages, scanning |
| Look | The original's pre-rendered 3D colony and gunmetal console, with chunkier and more colourful models |
| Art source | Every model is written in code. No stock or generated images |
| Screen | Portrait phone, isometric rock |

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
| The world, the rival factions and their temperaments, ore names | 45 building types. We start with 12 |
| Seeded, fixed-step simulation with commands in and snapshots out | The simulation code. It models a long 4X match |
| The isometric rock with craters and seams | The utility AI, which bankrupts itself |
| Asteroid engines and ramming | Desktop panels, tabs and function keys |

The mobile game gets a new, smaller simulation. Porting the old one would mean rebalancing and repairing it for a match length it was not built for.

## Structure

**A contract** is one sector: 6 to 9 rocks, one or two rivals, one goal and a deadline. One game day lasts 6 seconds, so 100 days is 10 minutes. Speeds are pause, 1x and 2x. Every order can be given while paused.

**A charter** is seven contracts on a branching route. After each win you keep one blueprint of three offered. A blueprint changes a rule, not a number: *Split warheads: scatter missiles split again, and silos hold 4 instead of 6.* You have three licences. A lost contract costs one, and the charter ends when they are gone.

**Between charters** you unlock hulls, warheads, factions and starting rocks. Nothing makes you stronger outright.

The game saves every game day and when it goes to the background. Coming back always opens paused, with one line on what is happening.

### The arc of a contract

| Minutes | What happens |
|---|---|
| 0 to 3 | Land, scan, first mine and power |
| 3 to 8 | First sales, first call from a rival, first raid |
| 8 to 14 | Fleet or fortress, a second rock, barrages traded |
| 14 to 20 | The finish: meet the goal, break the rival, or ram them |

### The first charter

| # | Contract | Teaches | Goal |
|---|---|---|---|
| 1 | First rock | Building, power, selling | Sell 20 crates |
| 2 | Company | Turrets, red alert, repair | Survive three raids |
| 3 | Unclaimed | Scanning, settling a second rock | Find and mine quazinc |
| 4 | The Magistrate | Calls, truces, promises | Hold a truce for 40 days, or break Kryll |
| 5 | Dry dock | Hull fitting, fleet orders | Destroy a gunship |
| 6 | Answering fire | Silos and strike lines | Flatten six buildings in one barrage |
| 7 | Tribunal | Engines and impact | Destroy Tribunal, by any means |

## The five views

The original put ten round keys beside the screen. Here there are five, under the thumb: **Scan, Rock, Fleet, Trade, Comms**. The top console shows only the date, the place and your money, plus colony totals on the Rock view.

### Scan: explore and plot

- **See.** The belt under a radar sweep. Scanner range shows as lit ground, and the rest is dark.
- **Explore.** Drag from a scout to a dark blip. It returns the rock's seams, craters and owner.
- **Send.** Drag from your rock to any other. The dotted course shows the days it will take. Let go to choose fleet, settlers or missiles.
- **Watch.** Rival fleets and missiles cross the same map, so you see a raid coming about 20 seconds ahead.

### Rock: build

- Pick a building and every legal cell lights up. Tap one and the building stands there as a ghost, with its reach drawn. **Build** confirms it.
- Or tap the ground first. A seam offers a mine straight away.
- After building, the same type stays picked, so a row of solar arrays is tap, Build, tap, Build.
- A cell is 64 x 40 px at normal zoom and the nearest cell always wins. Money is never spent on the first tap, so a near miss is free.
- Small rocks fit the screen. Larger ones pan with one finger and zoom with two.

Placement is a decision because every building has one spatial rule:

| Building | Does | Rule |
|---|---|---|
| Command | Runs the colony. Lose it and the rock is lost | Placed on landing |
| Mine | Digs one crate a day | Needs a seam |
| Refinery | Doubles mines | Only those it touches |
| Solar | Makes 4 power | Any open cell |
| Reactor | Makes 12 power | Damages all it touches if destroyed |
| Habitat | Brings 6 crew | Unhappy beside a mine or reactor |
| Life dome | Air for 12 crew | Any open cell |
| Vault | Holds 20 more crates | Raiders go for it first |
| Turret | Shoots ships and missiles | 2 cells of reach |
| Shield | Absorbs hits | Covers the 8 cells around it |
| Silo | Holds 6 warheads | Any open cell |
| Engine | Moves the rock | Front rim only |

### Trade: load the hold

A transporter hangs over the rock for 30 seconds every 12 days. Flick crates up into it and the total climbs as they land. Each ore has a price line for the last 20 days. Hold ore for a better price and you need vaults, which raiders love. Rivals also bid by call, above the market and with strings attached.

### Fleet: fit and command

You choose a hull and drag parts onto its mounts.

| Hull | Mounts | Role |
|---|---|---|
| Scout | 1 | Explores, spots for missiles |
| Fighter | 2 | Fast, cheap, dies easily |
| Bastion | 4 | Slow, holds the line |

| Part | Effect |
|---|---|
| Twin gun | Steady fire |
| Missile rack | One heavy volley a battle, fired by you |
| Shield | Absorbs, then recharges |
| Overdrive | Faster travel, free withdrawal |
| Drill ram | Breaks shields and buildings up close |

**Battles happen above the rock, on the same screen.** Your fleet, their fleet and your turrets all fire at once. Ships fly themselves. You make four calls:

1. **Tap a ship** to focus every gun on it.
2. **Fire racks**, once per battle.
3. **Red alert** doubles turret fire and stops the mines.
4. **Drag down** to withdraw before you lose the fleet.

A fleet is at most six ships, so each is worth caring about. Ships that survive keep their name and gain a mark.

### Missile barrages

This is the big attacking set piece, and it is one gesture.

1. Choose the target from Scan. You see the rival's rock as well as your scouts have seen it.
2. Load warheads from your silos.
3. **Drag a line across the rock.** Landing rings space themselves along it. A short line hits hard, a long line hits wide.
4. **Launch.** Every missile flies its own arc, their turrets pick some off, and the rest walk down your line.

| Warhead | Good for |
|---|---|
| Blast | One building, heavily |
| Scatter | Three light hits around the ring |
| Burner | A fire that spreads to neighbours until repaired |
| Breaker | Ignores shields |
| Decoy | No damage. Turrets shoot at it first |

They do it to you too. You see the rings appear on your own rock, and have until impact to raise the alert.

### Comms: rivals with faces

A call interrupts nothing until you answer. Each offers two or three replies, and each reply states its cost and consequence. Trust runs from 0 to 5.

| Rival | Temperament | Remembers |
|---|---|---|
| Magistrate Vex, Kryll | Accuses first, attacks second. Keeps a signed truce | Insults, for a long time |
| Uncle Odo, Motkaj | Always has a deal. Breaks it when a better one appears | Prices |
| The Elder, Brakkat | Quiet until struck, then hits back twice | Everything |

Two rules fix the desktop game's problem. **A signed truce really stops raids.** And **when a rival is about to break a promise, they give you a sign first**, so betrayal is something you could have seen.

Rivals do not run a hidden economy. Each contract gives them a plan, a strength that grows on a schedule, and reactions to what you do. That is easier to balance, and it cannot go bankrupt.

### Flying the rock

Engines sit on the front rim and push the rock up the screen, toward whatever you plotted.

- **To escape** a raid, or reach a richer field.
- **To ram.** The burn takes about a minute. They throw everything at you, and you can overburn for speed at the cost of your own engines. More engines and a heavier rock mean less damage to you.
- Everyone can see a burn on the scanner, so rivals react. Brakkat runs. Kryll fires every silo it has.

## Look and sound

**Models.** Weathered paint over metal, bronze pipework, copper caps, verdigris cladding, lit windows. One sun from the upper left and cold fill from the right. Each building has its own outline, readable at 60 px.

**Console.** Brushed gunmetal, recessed black glass and glowing readouts: red for dates, blue for places, amber for money, green for healthy. Lettering is Chakra Petch.

**Effects.** Guns fire strings of orange beads, as in the original. Ships use beams. Fire and smoke are shaped from layered noise.

**Sound.** Synthesised in code, as in Body Defense: relay clicks on the console, a low engine rumble, and radio-filtered voices without words.

**Original work.** This is a successor in spirit to *Fragile Allegiance*, not a copy. The models, faces, names, text and layout here are ours, and ship names from the original are avoided. The desktop game still uses two of them, "Combat Eagle" and "Sci-Tek".

## How the art is made

The 1996 game rendered 3D models to sprites. We do the same, with the models written in Python.

```
tools/models/forge.py       materials, shapes, light and camera
tools/models/buildings.py   the 12 buildings and the scaffold
tools/models/ships.py       hulls, warheads, engine bell
tools/models/rock.py        terrain, ore seams, loose rocks
tools/models/faces.py       the three ambassadors
tools/models/fx.py          fire, smoke, exhaust, sky and console metal
tools/models/pack.py        trims, adds bloom to lamps, writes the small files
```

`bake-all.sh` renders them with Blender's Cycles engine to transparent sprites. The game loads only the images, so **neither the app nor its players need Blender**. Changing a model means editing a few lines and baking again.

All the art for the screens is about 1.2 MB.

On the phone a frame is one rock image, about 30 building sprites and some effects. That should be light work, but it has **not yet been measured on a device**.

## Technology

The same stack as Body Defense: TypeScript, PixiJS 8, Ionic React and Capacitor for iOS, with the web build playable from a link.

| Layer | Rule |
|---|---|
| `src/game` | The simulation. Pure, seeded, fixed step. No browser access |
| `src/render` | PixiJS. Reads the simulation, never changes it |
| `src/app` | The console: React over the canvas |
| `tools/models` | The art, run by hand. Its output is committed |

From Body Defense we can reuse the approach to the fixed-step loop, sprite pooling, saves, the live tuning panel and the balance sweeps. This repository is under the MIT licence and Body Defense has none, so copying code across would publish it under MIT. That is the owner's call.

## Build order

Each step ends with something to play on a phone.

| Step | Playable result | Done when |
|---|---|---|
| 1. The rock | Build, mine and sell on one asteroid | It holds 60 fps on a real iPhone, and a new player builds five things unaided |
| 2. The raid | Turrets, red alert, damage and repair | Losing feels like the player's fault |
| 3. The belt | Scanning, settling, transporters | A second rock is worth the risk |
| 4. The war | Fitting, fleet battles, barrages | People replay it for the battles |
| 5. The rivals | Calls, truces, betrayal | Players talk about the characters |
| 6. The ram | Engines, burn, impact | It is the moment people show a friend |
| 7. The charter | Seven contracts, blueprints, saves, sound | A full charter can be won and lost |

A balance sweep, where a scripted player runs hundreds of contracts, starts at step 2 and runs in CI from then on.

## Risks

| Risk | Answer |
|---|---|
| Eight systems is a lot for 15 minutes | Contracts introduce one at a time. A system that is not fun at its step gets cut |
| Tall buildings hide those behind | Buildings are at most two cells tall, and fade while you place behind them |
| Touch cells are 40 px high | Nearest cell wins, a ghost comes first, and zoom is available. Test at step 1 |
| Battles become a light show | Four player calls, each with a visible effect |

## Still open

1. Should losing a contract cost a licence, as above, or allow a free retry?
2. Is Android wanted at launch, or iOS and web first?
3. May code be copied from Body Defense into this public MIT repository?
