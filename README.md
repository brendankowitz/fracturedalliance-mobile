# Fractured Alliance Mobile

A portrait, touch-first asteroid colony game for phones. Dig in, trade, talk, build a fleet, rain missiles on your rivals, or bolt engines to your rock and ram them.

**Status: playable.** The first two contracts are in: the opening flight, building, people, trade and raids. The other five, the open belt and fleets are designed but not built.

```sh
npm install
npm run dev        # play it, also from a phone on the same network
npm run verify     # lint, types, tests and build
npm run test:e2e   # plays it in a phone-sized browser
```

Needs Node 22.12 or later.

| Where | What |
|---|---|
| [`docs/functional-design.md`](docs/functional-design.md) | The story, the stages, how it plays and the exact rules |
| [`docs/technical.md`](docs/technical.md) | What we learned from the desktop version, how the art is made, and the stack |
| [`src`](src) | The game |
| [`tools/models`](tools/models) | Every model in the game, written in Python and rendered with Blender |
| [`design/art`](design/art) | The rendered sprites |
| [`design/prototype`](design/prototype) | Ten screens. The colony and the missile barrage can be played |

## Rendering the art

You only need this to change a model.

```sh
python3.13 -m venv .venv && .venv/bin/pip install bpy numpy pillow
tools/models/bake-all.sh "$PWD/.venv/bin/python" "$PWD/bake"
.venv/bin/python tools/models/pack.py bake design/art
```

## Building the screens

```sh
python3 design/prototype/build.py out design/art
```

This writes the screens as a Claude Design canvas.

## Licence

MIT. See [LICENSE](LICENSE).

The functional design also builds into an illustrated page (`pip install markdown` first):

```
python3 docs/page/build.py out-page docs/page/hero.jpg
```
