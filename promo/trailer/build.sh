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
# The opening has no stills of its own. A pose from each of its scenes does.
for pose in room:60 plan:68 failure:40 handset:30 apart:40 drift:40 smile:60; do
  scene=${pose%%:*}; at=${pose##*:}
  [ -f "$out/poses/$scene/00$at.webp" ] || SPP=${SPP:-32} W=${W:-1120} "$1" "$here/opening.py" "$out" "$scene" "--at=$at"
done
node "$here/boards.mjs" "$out"
"$1" "$here/script.py"
