#!/bin/sh
# s.sh "SHOTS" : quick site screenshots
cd "$(dirname "$0")/../../.." && SHOTS="$1" node tools/shot.mjs tools/tests/sites/cam.mjs --w ${W:-960} --h ${H:-540} --q ${Q:-high} --url "?mods=world,sites&site=hamlet" --log 2>&1 | grep -v "GL Driver\|vite\|^\[log\] init"
