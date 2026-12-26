#!/bin/sh
# Makes the trailer's boards and its script. Usage: promo/trailer/build.sh <python with bpy> [media dir]
# A still that is already there is kept: delete one to have it rendered again. SPP and W set quality, as in cine.py.
# Pictures of play come from `npm run screenshots`, which has to be run first, and again when the game changes.
set -e
[ $# -ge 1 ] || { echo "usage: build.sh <python with bpy> [media dir]" >&2; exit 2; }
here=$(cd "$(dirname "$0")" && pwd); out=${2:-$here/../media}; mkdir -p "$out/stills"
for shot in $(sed -n 's/^def \([a-z]*\)_s().*/\1/p' "$here/cine.py"); do
  [ "$shot" = tribunal ] || [ -f "$out/stills/$shot.png" ] || SPP=${SPP:-32} W=${W:-1120} "$1" "$here/cine.py" "$out/stills" "$shot"
done
# Some scenes listen to the sound, which comes from voices/, music/ and sfx/.
[ -f "$out/cut/audio/04-desk-2.wav" ] || POSES=0 node "$here/edit/cut.mjs" "$out" x
# The opening has no stills of its own. A pose from each of its scenes does.
for pose in opening/plan:68 opening/failure:40 opening/apart:40 opening/drift:40 opening/wake:80 screen/room:60 screen/nobody:30; do
  scene=${pose#*/}; at=${scene##*:}; scene=${scene%%:*}
  [ -f "$out/poses/$scene/00$at.webp" ] || SPP=${SPP:-32} W=${W:-1120} "$1" "$here/${pose%%/*}.py" "$out" "$scene" "--at=$at"
done
node "$here/boards.mjs" "$out"
"$1" "$here/script.py"
