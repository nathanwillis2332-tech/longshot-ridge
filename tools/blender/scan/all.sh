#!/bin/bash
# rebuilds every person from the downloaded models in $1 (man0..5.glb, sniper.glb)
D=$(dirname "$0"); for m in man0 man5 man2 man4; do $D/build.sh $1/$m.glb $m; done; WRAP=1 LEGTOP=.565 $D/build.sh $1/man1.glb man1; WRAP=1 $D/build.sh $1/man3.glb man3; WRAP=1 $D/build.sh $1/sniper.glb sniper
