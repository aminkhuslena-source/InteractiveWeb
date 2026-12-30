#!/bin/sh
# After editing blender/kit/nc-kit.blend in Blender and saving it:  sh blender/kit/build.sh        writes public/models/kit.glb
# After a new model (scripts/convert.mjs), once:                   sh blender/kit/build.sh tower  rounds the tower's edges
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; W="$(mktemp -d)"; W="$(cygpath -m "$W" 2>/dev/null || echo "$W")"; set -e; log() { grep -E "MADE|BEVEL|rror|line [0-9]" || true; }
if [ "$1" = tower ]; then node blender/export.mjs "$W"; "$B" -b --factory-startup --python-exit-code 1 -P blender/kit/bevel.py -- "$W/tower.glb" "$W/out.glb" 2>&1 | log; node blender/kit/pack.mjs tower "$W/out.glb"
else "$B" -b blender/kit/nc-kit.blend --python-exit-code 1 -P blender/kit/export.py -- "$W/kit.glb" 2>&1 | log; node blender/kit/pack.mjs kit "$W/kit.glb"; fi
rm -r "$W"
