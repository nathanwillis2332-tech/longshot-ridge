#!/bin/bash
# zombies.sh dir : the walking dead and the survivors, from the textured models in $1 (nurse, hoodie, office, fat, riot, brute, woman, man .glb; they look along +X, base colour only)
set -e; D=$(dirname "$0"); T=${LR_TMP:-$(python3 -c 'import tempfile; print(tempfile.gettempdir())')}/scan; mkdir -p $T; export FACEX=1 DENSE=2 LODS=38000,6500,2000
one() { python3 -W ignore $D/fit.py $1/$2.glb $T/$2.npz --h 1.80 | tail -3; python3 $D/skin.py $T/$2.npz $T/$2s.npz 2>&1 | grep -E "unweighted|rest|twist|Error|error" || true; python3 $D/pack.py $T/$2s.npz $T/$2 $2; }
export ZOMBIE=1; one $1 nurse; one $1 hoodie; SLEEVE=.36 one $1 office; SATSKIN=.24 BAREFOOT=1 SLEEVE=.22 one $1 fat; RELIEF=4 one $1 riot; FLESHY=1 SLEEVE=.25 one $1 brute
MIRROR=R RELIEF=4 one $1 woman; RELIEF=4 one $1 man
