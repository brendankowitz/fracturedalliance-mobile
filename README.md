<div align="center">

# Asteroid Alliance

**Run a mining colony on an asteroid, in the wreck of a broken world.**
Dig, trade, keep everyone breathing, and keep the roof on when Magistrate Vex and their ships come.

[**▶ Play it**](https://brendankowitz.github.io/fracturedalliance-mobile/) · TypeScript · React · PixiJS

</div>

---

<img src="docs/screenshots/start.jpg" width="100%" alt="The title: a busy colony on an asteroid, with a cargo hauler docked above it. Placing a habitat: every spot it could stand on is outlined in gold. A raid: red Chelk ships dive at the colony while the turrets and the scout ship fire back." />

---

## The game

You are the newest captain of Helion, the last big company still working the belt. You get a rock called
Anvil, a battered scout called *Late Fee*, 1,000 credits and three licences. It is played upright, on a
phone, with one thumb.

**Where you build is the puzzle.** Mines stand on ore, waterworks on ice. A refinery doubles the two
mines it touches, but nobody sleeps well beside one. Tap a building and the ground it can use lights up.

**A colony is as big as its smallest need.** People want housing, air, water and power. Leave room to
spare and they pay double rent. Run short of air or water and they leave on the next hauler.

**The hauler comes every 12 days.** Hold an ore to stream crates into its hold. Every crate you sell pushes
its price down, so it pays to wait, and to sell a mix. Waiting needs vaults, and raiders love vaults.

**Better guns are ordered, not found.** The first gun you can build is a pop gun. Plans for a twin turret
come on the next hauler, so order them before you need them.

**Going badly?** Start the same contract again on the same rock. It costs no licence.

<img src="docs/screenshots/money.jpg" width="100%" alt="Trading: crates stream up into the hauler, with prices and stock for four ores below. The credits sheet: rent, wages and what the next hauler will bring. The twin turret's plans: order them, and they land in six days." />

## The story

Thirty-one years ago this belt was a planet called Concord, and four peoples lived on it. Then it broke, in one
night. Nobody admits to anything.

Your neighbours are what is left of them. **Uncle Odo** runs the harbour, does favours and plans a supper.
**Magistrate Vex** fines you for existing. **The Elder** is made of stone, and waits. They ring, and you answer. What
you say has a price, and it is always on the button.

And every contract turns up a **recording**: a few seconds from that night. Your employer would like it in the
furnace, and pays for it. You can also keep it.

Seven contracts in one run, out of nine in all, lead to what happened, and to what becomes of the belt. **How it ends is
up to you, and there is more than one way.**

<img src="docs/screenshots/story.jpg" width="100%" alt="The opening: steering the asteroid through beacons with three engines burning underneath. A call from Magistrate Vex, a red crab in a collar, on a pane of glass over the rock. The second recording, on a scorched piece of metal, with two buttons: keep it, or burn it." />

## What there is to do

**A map.** Send *Late Fee* into the dark, settle a second rock and set up a freighter between the two. Out there are
mines, raiders lying in wait, and the odd thing that somebody left behind.

<img src="docs/screenshots/belt.jpg" width="100%" alt="The belt map: two settled rocks, a scout on its way through the dark, and rocks nobody has looked at yet. A second rock called Thimble, with two mines. A find: a cracked dome with a garden still growing in it, and three things to do about it." />

**Neighbours who want things.** Fill their orders, pay up or refuse, send gifts and agents, and sign truces.

<img src="docs/screenshots/people.jpg" width="100%" alt="Two contracts to choose from: one with a map, one with three buyers. Uncle Odo, a walrus with a monocle, calls about a present. The Elder, a face of purple stone with green crystals for hair, has seen that another order was filled first." />

**War, two ways.** Drag guns, racks and shields onto a hull, and save the rockets for the moment that counts. Or
draw a line across a rock full of missiles: a short one hits hard, a long one hits wide, and you see what it will flatten
before you launch.

<img src="docs/screenshots/war.jpg" width="100%" alt="A battle over the colony: a volley of rockets bursts on a big red gunship while fighters and a bastion circle it. Aiming a barrage: a line across the enemy rock, with a mark on every building it will flatten. The barrage comes down: missiles on trails of smoke, and the first buildings going up in flames." />

## Playing it again

Every charter begins with a choice of three captains, each with a gift and a flaw. After each contract you keep a
blueprint that bends a rule. The rocks and the sky are dealt afresh, and at two forks you can take the other contract.

**The open belt** is a round of about twelve minutes. Every hauler asks for more than the one before, and three that
leave short end it. Halfway through, something large goes wrong, and you are told in good time. A belt code, two words
and a number, gives a friend the same belt, and everyone gets the same belt of the day.

<img src="docs/screenshots/crisis.jpg" width="100%" alt="The recall: a white and orange Helion ship hangs over a colony on red alert, with its health bar half empty. The great tide: dust streams past, and an engine under the rock burns bright. The caretakers: two buildings sit under pink glue, and flags stand on two more." />

<img src="docs/screenshots/again.jpg" width="100%" alt="Choosing a captain: a portrait, a gift and a flaw. Late in a round: a crowded rock, and a hauler that wants a great many crates. The end of a round: a picture of the colony with the score and the belt code, to share." />

## The contracts

All of them can be played, to the end.

| | |
|---|---|
| **1. First rock** | Fly the rock in, build a colony and ship 240 crates |
| **2. Company** | The same, with three raids on the way |
| **3. Unclaimed** | A map, a second rock, and 20 crates of nightglass to bring home |
| **3. The long haul** | In place of the other one. Three orders to fill, from three neighbours |
| **4. The Magistrate** | 320 crates, while Vex sends a demand every 12 days |
| **5. Dry dock** | Build a fleet, and stop one terrible ship |
| **5. Answering fire** | In place of the other one. Missiles, both ways |
| **6. Crossfire** | Engines of your own |
| **7. The harbour** | One last journey |
| **Open belt** | A quick game with a belt of the day, once you have won contract 2 |

The story was written anew at the end of December 2026. A charter that you began before that goes on in the old story, to its end.

After one visit it also plays without a connection. Add it to the home screen, and it fills the whole screen.

The whole design is in [`docs/functional-design.md`](docs/functional-design.md), and the story behind it in
[`docs/story`](docs/story/README.md). **Both give everything away.**

## Running it

Needs Node 22.12 or later.

```bash
npm ci
npm run dev          # play it, also from a phone on the same network
npm run verify       # lint, types, unit tests and the production build
npm run test:e2e     # plays the built game in Chromium and WebKit
npm run screenshots  # takes the pictures on this page again
```

## iOS

The native project lives in `ios/` and is committed. Capacitor is configured in
`capacitor.config.ts`: app id `com.brendankowitz.asteroidalliance`, display name
Asteroid Alliance, `dist` as the web directory, no WKWebView content inset since the
game handles safe areas itself, and the night-sky background colour for the launch
screen. The Xcode project is iPhone only, portrait only, and targets iOS 16. Local
Xcode signing stays automatic. `DEVELOPMENT_TEAM` is not committed.

`ios/App/App/public`, `capacitor.config.json`, `config.xml`, and the Cordova plugin
folder are generated by `cap sync` and stay out of git. Capacitor needs Node 24. After a web change:

```bash
npm ci
npm run cap:sync      # npm run build && npx cap sync ios
npx cap open ios      # opens the project in Xcode
```

### TestFlight

The **TestFlight** workflow runs only from `main`, and only when started by hand from
the Actions tab. It uses the `testflight` environment. Under **Deployment
branches and tags** that environment should allow only the branch `main`, because the check in
the workflow file could be edited on another branch. Store these secrets in that environment, not
as repository secrets:

- `APPLE_TEAM_ID`
- `APP_STORE_CONNECT_API_KEY`
- `APP_STORE_CONNECT_API_KEY_ID`
- `APP_STORE_CONNECT_ISSUER_ID`
- `BUILD_CERTIFICATE_BASE64`
- `BUILD_PROVISION_PROFILE_BASE64`
- `KEYCHAIN_PASSWORD`
- `P12_PASSWORD`

The workflow archives a Release build, exports a signed IPA, and uploads it with the
App Store Connect API key. The build number is the workflow run number and the
attempt number, so re-running a run does not repeat a build number. Apple refuses a number lower
than the last one, so start a new run rather than an old one again.

## How it is built

**The simulation is pure TypeScript.** It runs at a fixed 30 steps a second from a seed, with no browser,
no clock and no `Math.random`, and lint stops anyone adding them. The same seed and the same taps give the same game.

**React stops at the canvas.** PixiJS draws the rock and everything on it. React draws the panels.

**Every picture is ours, and made in code.** Buildings, ships, rocks and faces are modelled in Python and
rendered with Blender. Ships are rendered at 24 headings and turrets at 72, under one light, so they always face what they are doing.

**Every noise is ours too, and made in code.** Clay, stone, metal and glass are struck, scraped and blown up in Python, and packed
into one small file. Until it has come, the game makes each noise itself, with Web Audio. The voices of the key scenes are
recorded with ElevenLabs' synthetic voices. The title theme and
the music for a fight were made with Suno, and the calm pieces with ElevenLabs.

**Balance is played, not guessed.** Scripted players run whole contracts on many rocks, some of them careful and some of them
not. Only building mines loses. Growing a colony wins. Silence mostly loses where talking wins. Every way through the
story can be won. The numbers are in [`docs/technical.md`](docs/technical.md).

| Where | What |
|---|---|
| [`src/game`](src/game) | The simulation. Every cost and date is in `content.ts` |
| [`src/render`](src/render) | What is on the canvas |
| [`src/app`](src/app) | Panels, screens, story and sound |
| [`src/progress`](src/progress) | Licences, what was found, and saves |
| [`tools/models`](tools/models) | Every model in the game |
| [`design/art`](design/art) | The rendered pictures |
| [`tools/sounds`](tools/sounds) | Every noise in the game |
| [`design/sounds`](design/sounds) | The pack of them that the game loads |
| [`docs/technical.md`](docs/technical.md) | More on all of this |

### Rendering the art

Only needed to change a model.

```bash
python3.13 -m venv .venv && .venv/bin/pip install bpy numpy pillow
tools/models/bake-all.sh "$PWD/.venv/bin/python" "$PWD/bake"
.venv/bin/python tools/models/pack.py bake design/art
```

### Rendering the sounds

Only needed to change a noise. It takes numpy and ffmpeg.

```bash
.venv/bin/python tools/sounds/make.py design/sounds/rendered
.venv/bin/python tools/sounds/pack.py design/sounds/rendered
```

### Putting it online

Every push to `main` is tested, built and put on GitHub Pages by `.github/workflows/deploy-pages.yml`.

## Licence

MIT. See [LICENSE](LICENSE).
