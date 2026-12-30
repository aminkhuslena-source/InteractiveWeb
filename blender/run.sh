#!/bin/sh
# sh blender/run.sh <work folder> <view,view|all> [scale] [samples] [save.blend]: pictures land in <work folder>/try or, at full size, <work folder>/full
W="$1"; O=try; [ "${3:-1}" = 1 ] && O=full
nice -n 10 "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 1 -P blender/scene.py -- "$W/glb" "$W/$O" "$2" "${3:-1}" "${4:-160}" $5 2>&1 | grep -E "READY|DONE|rror|rror:|did not|line [0-9]+|Candidates|WARNING" | grep -v "CUEW\|HIPEW" | cut -c1-400
