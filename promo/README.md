# Promotion

Everything made to announce the game. None of it goes into the game or its website.

| Folder | Holds | Can it be made again? |
|---|---|---|
| `trailer/` | The shot list (`shots.json`), the script written from it (`script.md`), the cameras and the build | It is the source |
| `trailer/edit/` | The cut: `index.jsx` is the picture, `mix.json` the sound, `cut.mjs` renders both | It is the source |
| `media/boards/` | One picture for each shot | Yes: `trailer/build.sh` |
| `media/stills/` | Blender renders, not in git | Yes, slowly: `trailer/build.sh` |
| `media/poses/` | The stop motion, pose by pose, not in git | Yes, in a few hours without a graphics card: see below |
| `media/film/` | Play, frame by frame, not in git | Yes: see below |
| `media/voices/`, `media/sfx/`, `media/music/`, `media/clips/` | Voices, sounds, music and moving pictures, not in git | **No.** The same prompt gives a different take. `trailer/voices.json` and `trailer/takes.json` say where each one is |

To make the boards again, with the voices, music and sounds in `media/`: `npm run screenshots`, then `promo/trailer/build.sh <python with bpy>`.

To cut the trailer, with everything in `media/`:

```sh
FILM=$PWD/promo/media/film npx playwright test --config playwright.screenshots.config.ts --project shots -g '\b(build|plate|battle|aiming and barrage|ram)$'
(cd promo/trailer/edit && npm ci)
POSES=0 node promo/trailer/edit/cut.mjs promo/media x             # the sound alone, which the puppets listen to
SPP=14 W=1280 <python with bpy> promo/trailer/puppets.py promo/media
SPP=14 W=1280 <python with bpy> promo/trailer/opening.py promo/media  # the opening
SPP=14 W=1280 <python with bpy> promo/trailer/screen.py promo/media   # the control room, and the call on the glass
node promo/trailer/edit/cut.mjs promo/media trailer.mp4
```

The trailer is stop motion. `trailer/clay.py` makes the game's own models again in modelling clay, with brass, copper and steel where
a model maker would use them. `trailer/puppets.py` moves them, 12 poses a second, each held for two frames. Mouths follow the recorded
voices, and so does the caller on the glass, so after a change to `mix.json` those scenes are to be shot again:
delete their folder in `media/poses/`. `--at=0,12,24` shoots only those poses, to try something out. It needs `fonttools` and `brotli`
beside bpy, for the letters of the title. Boards and stills keep the game's own materials.

The title is one field, on shot 27 of `shots.json`. Another studio has a strategy game called *Fractured Alliance* on Steam, so the
trailer says *Asteroid Alliance* for now. Neither name has had a trademark check.

`trailer/voices.json` holds the cast, the direction for each line and the id of each take. The recordings are in the
ElevenLabs account, in the flow "Fractured Alliance trailer - voices". A file is called `<shot>-<who>-<take>.mp3`.

Keep every take that is used, and beside it a note of the service, the prompt, the settings and the take's id.
Suno: 5 to 10 downloads for the whole trailer. Listen there first, and download only what is chosen.
