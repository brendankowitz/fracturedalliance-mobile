#!/bin/sh
# Bakes every sprite the game loads. Usage: bake-all.sh <python with bpy> <out dir>
cd "$(dirname "$0")"; PY=$1; OUT=$2; export SPP=${SPP:-96}
$PY fx.py $OUT &
$PY bake.py $OUT building:command building:habitat building:life building:water building:solar building:reactor building:mine building:refinery building:vault building:turret building:turret_base building:shield building:silo building:engine building:scaffold ships:scout ships:fighter ships:bastion ships:raider ships:gunship ships:hauler ships:blast ships:scatter ships:burner ships:breaker ships:decoy ships:bell rock:seam-selenium rock:seam-asteros rock:seam-crystalite rock:seam-quazinc rock:seam-ice rock:pebble-wild rock:pebble-ally rock:pebble-kryll rock:pebble-motkaj &
SPP=64 $PY bake.py $OUT faces:brakkat faces:kryll rock:home rock:rival faces:motkaj &
SPP=40 $PY turn.py $OUT turret raider hauler scout gunship fighter bastion freighter odo grund contempt helion blast scatter burner breaker decoy &
wait
SPP=96 $PY bake.py $OUT maprocks:map-anvil maprocks:map-tribunal maprocks:map-ice maprocks:map-core maprocks:map-wreck maprocks:map-concord maprocks:map-rock-1 maprocks:map-rock-2 maprocks:map-rock-3 maprocks:map-rock-4 maprocks:map-rock-5 maprocks:map-rock-6 rock:crater-new &
SPP=64 $PY bake.py $OUT lands:rival-kryll lands:rival-hollum lands:rival-grund lands:tribunal &
SPP=110 $PY bake.py $OUT captains:captain-racer captains:captain-union captains:captain-smuggler captains:captain-botanist captains:captain-cartographer captains:captain-debtor &
$PY bake.py $OUT icons:icon-scan icons:icon-fleet icons:icon-comms icons:icon-freighter &
$PY bake.py $OUT finds:find-ferry finds:find-playground finds:find-hum finds:find-garden finds:find-vault finds:find-signal finds:find-wreck finds:find-cache finds:find-stranger finds:find-ruin &
wait
