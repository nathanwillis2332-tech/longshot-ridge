#!/bin/bash
# build.sh in.glb name [height] : one downloaded A-pose character -> rigged, LOD'd, masked game asset. Env: SCARF, WRAP, OV (joint overrides json)
set -e; D=$(dirname "$0"); T=${LR_TMP:-$(python3 -c 'import tempfile; print(tempfile.gettempdir())')}/scan; mkdir -p $T
python3 $D/fit.py "$1" $T/$2.npz --h ${3:-1.80} ${OV:+--ov "$OV"}
python3 $D/skin.py $T/$2.npz $T/$2s.npz 2>&1 | grep -E "unweighted|rest|twist|Error|error" || true
python3 $D/pack.py $T/$2s.npz $T/$2 $2
