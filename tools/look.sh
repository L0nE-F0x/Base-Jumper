#!/usr/bin/env bash
# tools/look.sh name "hash1" "hash2" ...  -> shots/name.png contact sheet (2 columns)
cd "$(dirname "$0")/.."; n=$1; shift; a=(); f=(); i=0; for h in "$@"; do a+=("shots/_$n$i.png" "$h"); f+=("shots/_$n$i.png"); i=$((i+1)); done
timeout 100 node tools/shot.mjs "${a[@]}" ${LOOKARGS:-} 2>&1 | grep -v "world\|WebGPU {" ; magick montage "${f[@]}" -tile ${COLS:-2}x -geometry ${GEO:-960x540}+3+3 -depth 8 -quality 92 "shots/$n.jpg"
