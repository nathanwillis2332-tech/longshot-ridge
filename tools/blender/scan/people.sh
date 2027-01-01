#!/bin/bash
# people.sh dir [names] : the bodies of 31 December 2026 (human/cast.js) from the dense models in dir (<name>.glb), made with Hunyuan3D from drawn views. Then run lods.mjs and loose.py (also with "zombies").
D=$(dirname "$0"); T=${LR_TMP:-$(python3 -c 'import tempfile; print(tempfile.gettempdir())')}/scan; mkdir -p $T; export CENTRE=hands; S=$1; shift; W=${*:-trader elder baker mechanic captain scout gunner runner granny gaunt worker fireman}
for n in $W; do echo "== $n"; python3 $D/prep.py $S/$n.glb $T/p_$n.glb; case $n in
  trader) MITT=.417,.928,.114 WRAP=1 $D/build.sh $T/p_$n.glb $n ;;
  baker) MITT=.525,.833,.016 WRAP=1 $D/build.sh $T/p_$n.glb $n ;;
  captain) MITT=.476,.857,.089 $D/build.sh $T/p_$n.glb $n ;;
  gunner) MITT=.510,.888,.146 $D/build.sh $T/p_$n.glb $n ;;
  mechanic) MITT=.487,.871,.107 $D/build.sh $T/p_$n.glb $n ;;
  elder|scout) WRAP=1 $D/build.sh $T/p_$n.glb $n ;;
  runner) $D/build.sh $T/p_$n.glb $n ;;
  granny) ZOMBIE=1 WRAP=1 LODS=38000,6500,2000 $D/build.sh $T/p_$n.glb $n ;;
  fireman) THUMB=front ZOMBIE=1 LODS=38000,6500,2000 $D/build.sh $T/p_$n.glb $n ;;
  *) ZOMBIE=1 LODS=38000,6500,2000 $D/build.sh $T/p_$n.glb $n ;; esac; done
