#!/usr/bin/env bash
# Render de las secuencias de motion graphics.
#   ./render.sh [ids...]            ej.: ./render.sh s1 s5   (sin ids = todas)
# Variables:
#   FPS=30000/1001  DPR=1 (2 = 4K)  WORKERS=4
#   MODE=h264    → MG_<id>_fill.mp4 (gráfico sobre negro) + MG_<id>_matte.mp4 (alfa en luminancia)
#   MODE=prores  → MG_<id>.mov ProRes 4444 con canal alfa (archivos muy pesados)
#   KEEP=1 conserva los PNG intermedios.
set -euo pipefail
cd "$(dirname "$0")"
REPO=$(cd ../.. && pwd)
FPS=${FPS:-30000/1001}; DPR=${DPR:-1}; WORKERS=${WORKERS:-4}; MODE=${MODE:-h264}
FR=$REPO/build/mezquital/frames; OUT=${OUT:-$REPO/build/mezquital/out}
mkdir -p "$FR" "$OUT"
# id a b  (leídos de seqs.js)
mapfile -t SEQ < <(grep -oE "const S[0-9]+ = \{ id: '[a-z0-9_]+', a: [0-9.]+, b: [0-9.]+ \}" seqs.js | sed -E "s/.*id: '([^']+)', a: ([0-9.]+), b: ([0-9.]+).*/\1 \2 \3/")
want=("$@")
COLOR="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
for row in "${SEQ[@]}"; do
  read -r id a b <<<"$row"
  if ((${#want[@]})) && [[ ! " ${want[*]} " == *" $id "* ]]; then continue; fi
  echo "== $id  $a → $b s"
  node capture.cjs frames "$FR/$id" "$a" "$b" "$FPS" "$DPR" "$WORKERS"
  if [[ $MODE == prores ]]; then
    ffmpeg -hide_banner -loglevel error -y -framerate "$FPS" -i "$FR/$id/f%05d.png" \
      -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le -vendor apl0 "$OUT/MG_${id}.mov"
  else
    ffmpeg -hide_banner -loglevel error -y -framerate "$FPS" -i "$FR/$id/f%05d.png" \
      -filter_complex "color=black:s=$((1920*DPR))x$((1080*DPR)):r=$FPS[k];[k][0:v]overlay=shortest=1:format=auto,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" \
      -c:v libx264 -preset slow -tune animation -crf 15 $COLOR -movflags +faststart "$OUT/MG_${id}_fill.mp4"
    ffmpeg -hide_banner -loglevel error -y -framerate "$FPS" -i "$FR/$id/f%05d.png" \
      -vf "alphaextract,format=gray,scale=in_range=pc:out_range=tv,format=yuv420p" \
      -c:v libx264 -preset slow -tune animation -crf 17 $COLOR -movflags +faststart "$OUT/MG_${id}_matte.mp4"
  fi
  [[ ${KEEP:-0} == 1 ]] || rm -rf "${FR:?}/$id"
  ls -la "$OUT" | grep "MG_${id}" || true
done
