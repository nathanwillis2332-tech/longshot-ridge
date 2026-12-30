#!/bin/bash
# Runs an FX test against a private snapshot so other agents' half-saved files cannot break it. usage: run.sh [--sync] script.mjs [shot.mjs args]
M=$(cd "$(dirname "$0")/../../.." && pwd); S=$(node -p "require('node:os').tmpdir()")/lr-fx; mkdir -p $S
if [ "$1" = "--sync" ] || [ ! -d $S/src ]; then [ "$1" = "--sync" ] && shift; rm -rf $S/src $S/public $S/tools; cp -a $M/src $M/public $M/tools $M/index.html $M/package.json $M/vite.config.js $S/; ln -sfn $M/node_modules $S/node_modules; fi
rm -rf $S/src/fx $S/src/audio $S/public/assets/fx $S/tools/tests; cp -a $M/src/fx $M/src/audio $S/src/; cp -a $M/public/assets/fx $S/public/assets/; cp -a $M/tools/tests $S/tools/
mkdir -p $S/shots/fx $M/shots/fx; rm -f $S/shots/fx/*; cd $S; node $M/node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5199 --strictPort >/dev/null 2>&1 & VP=$!; trap "kill $VP 2>/dev/null" EXIT; cd $S; sleep 2; node tools/shot.mjs "$@" --port 5199 2>&1 | grep -v "GPU stall\|404 (Not" | cut -c1-600; cp -a $S/shots/fx/. $M/shots/fx/
