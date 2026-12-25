# Promotion

Everything made to announce the game. None of it goes into the game or its website.

| Folder | Holds | Can it be made again? |
|---|---|---|
| `trailer/` | The shot list (`shots.json`), the script written from it (`script.md`), the cameras and the build | It is the source |
| `media/boards/` | One picture for each shot | Yes: `trailer/build.sh` |
| `media/stills/` | Blender renders, not in git | Yes, slowly: `trailer/build.sh` |
| `media/music/`, `media/voices/`, `media/clips/` | Music, voices and sounds, moving pictures, as each is made | **No.** The same prompt gives a different take |

To make the boards again: `npm run screenshots`, then `promo/trailer/build.sh <python with bpy>`.

`trailer/voices.json` holds the cast, the direction for each line and the id of each take. The recordings are in the
ElevenLabs account, in the flow "Fractured Alliance trailer - voices".

Keep every take that is used, and beside it a note of the service, the prompt, the settings and the take's id.
Suno: 5 to 10 downloads for the whole trailer. Listen there first, and download only what is chosen.
