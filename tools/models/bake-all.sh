#!/bin/sh
# Bakes every sprite the game loads. Usage: bake-all.sh <python with bpy> <out dir>
# SPP=8 bakes the whole set quickly and roughly, to see that it still builds. JOBS is how many bakes run at once.
# Then pack.py <out dir> <art dir>. Fails if any bake failed.
cd "$(dirname "$0")" || exit 1
PY=$(command -v "$1") OUT=$2
export PY OUT SPP
[ -n "$PY" ] && [ -n "$OUT" ] || { echo "usage: bake-all.sh <python with bpy> <out dir>" >&2; exit 2; }

# Each line: samples, script, names. The faces that move are baked in pieces, which figures.py lists.
{ cat <<'BAKES'
0 fx.py
96 joints.py
96 bake.py building:command building:habitat building:life building:water building:solar building:reactor building:mine building:refinery building:vault building:canteen building:canteen_dark building:turret building:turret_base building:popgun building:popgun_base building:catcher building:catcher_base building:shield building:silo building:engine building:scaffold ships:scout ships:fighter ships:bastion ships:raider ships:gunship ships:hauler ships:blast ships:scatter ships:burner ships:breaker ships:decoy ships:bell rock:seam-selenium rock:seam-asteros rock:seam-crystalite rock:seam-quazinc rock:seam-ice rock:pebble-wild rock:pebble-ally rock:pebble-kryll rock:pebble-motkaj
64 bake.py rock:home rock:rival
40 turn.py turret popgun catcher raider hauler docking scout gunship fighter bastion freighter odo grund contempt helion ferry blast scatter burner breaker decoy
96 bake.py maprocks:map-anvil maprocks:map-tribunal maprocks:map-ice maprocks:map-core maprocks:map-wreck maprocks:map-concord maprocks:map-harbour maprocks:map-rock-1 maprocks:map-rock-2 maprocks:map-rock-3 maprocks:map-rock-4 maprocks:map-rock-5 maprocks:map-rock-6 rock:crater-new
64 bake.py lands:rival-kryll lands:rival-hollum lands:rival-grund lands:tribunal
64 bake.py chairs:last-four chairs:last-one chairs:last-plug
64 bake.py harbour:harbour harbour:harbour-1 harbour:harbour-2 harbour:harbour-3 harbour:harbour-4 harbour:harbour-doors-1 harbour:harbour-doors-2 harbour:harbour-doors-3 harbour:harbour-doors-4 harbour:harbour-kitchen harbour:harbour-gate harbour:harbour-welcome
128 bake.py icons:icon-scan icons:icon-fleet icons:icon-comms icons:icon-freighter icons:icon-plans icons:icon-seam-selenium icons:icon-seam-asteros icons:icon-seam-crystalite icons:icon-seam-quazinc icons:icon-seam-ice
140 bake.py finds:find-ferry finds:find-playground finds:find-hum finds:find-garden finds:find-vault finds:find-signal finds:find-wreck finds:find-cache finds:find-stranger finds:find-ruin
96 bake.py caretakers:flag caretakers:glue
128 bake.py glass:glass-foot glass:glass-badge glass:glass-ours glass:glass-wreck
96 bake.py wrecks:half-boat wrecks:wreck-ribs wrecks:wreck-bell wrecks:wreck-tank
96 bake.py hall:hall-up hall:hall-down hall:hall-odo-away hall:hall-odo-here hall:hall-odo-sits
64 bake.py scenes:halls scenes:halls-first scenes:halls-windows scenes:halls-sides scenes:halls-door scenes:halls-steps scenes:halls-crown scenes:anvil-camp scenes:anvil-dock scenes:anvil-engines scenes:half-window scenes:half-torn
BAKES
"$PY" figures.py; } | xargs -P "${JOBS:-2}" -L 1 sh -c 'export SPP=${SPP:-$1}; script=$2; shift 2; "$PY" "$script" "$OUT" "$@" || { echo "FAILED $script $*" >&2; exit 1; }' _
