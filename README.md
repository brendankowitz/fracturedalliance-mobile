# Fractured Alliance Mobile

A portrait, touch-first asteroid colony game for phones. Dig in, trade, talk, build a fleet, rain missiles on your rivals, or bolt engines to your rock and ram them.

**Status: design.** There is no game code yet. This repository holds the design, the art and two playable sketches.

| Where | What |
|---|---|
| [`docs/functional-design.md`](docs/functional-design.md) | The story, the stages, how it plays and the exact rules |
| [`docs/technical.md`](docs/technical.md) | What we learned from the desktop version, how the art is made, and the stack |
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
