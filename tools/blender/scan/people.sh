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
# The player (1 January 2027), from three drawn views (front, back, left). project.py first puts the cloth of the pictures back on the model:
#   STIFF=6 python3 project.py operator.glb operator_p.glb front.png:0:1:4 back.png:180:1:4 left.png:90:.7:1.2
#   SAT=.9 LUM=.86 python3 prep.py operator_p.glb $T/p_operator.glb 90000; LODS=56000,7000,1800 CENTRE=hands ./build.sh $T/p_operator.glb operator; then lods.mjs and loose.py, both also with "zombies"
