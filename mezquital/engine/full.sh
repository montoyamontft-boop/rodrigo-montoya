#!/usr/bin/env bash
# Une las secuencias en dos videos de la línea final completa (0:00–6:20.96), en 1080p:
#   Graficos_Valle_Mezquital.mp4        gráfico sobre negro
#   Graficos_Valle_Mezquital_matte.mp4  transparencia (blanco = visible)
# Negro durante los testimonios 2 y 7 y donde no hay gráfico.
set -euo pipefail
cd "$(dirname "$0")"
REPO=$(cd ../.. && pwd); IN=${IN:-$REPO/build/mezquital/out}; OUT=${OUT:-$REPO/salida/Graficos_Valle_Mezquital}
DUR=380.96; FPS=30000/1001; mkdir -p "$OUT"
mapfile -t SEQ < <(grep -oE "const S[0-9]+ = \{ id: '[a-z0-9_]+', a: [0-9.]+, b: [0-9.]+ \}" seqs.js | sed -E "s/.*id: '([^']+)', a: ([0-9.]+), b: ([0-9.]+).*/\1 \2 \3/")
declare -A CUT=([s5]="181.2,187.5" [s7]="255.7,268.6")
build() { # kind suffix crf
  local kind=$1 suf=$2 crf=$3 inputs=(-f lavfi -i "color=black:s=1920x1080:r=$FPS:d=$DUR") fc="" prev="0:v" k=1
  for row in "${SEQ[@]}"; do
    read -r id a b <<<"$row"; inputs+=(-i "$IN/MG_${id}_${kind}.mp4")
    local en=""; [[ -n ${CUT[$id]:-} ]] && en=":enable='not(between(t,${CUT[$id]}))'"
    fc+="[$k:v]setpts=PTS-STARTPTS+$a/TB[v$k];[$prev][v$k]overlay=eof_action=pass$en[o$k];"; prev="o$k"; k=$((k+1))
  done
  fc+="[$prev]format=yuv420p[out]"
  ffmpeg -hide_banner -loglevel error -y "${inputs[@]}" -filter_complex "$fc" -map "[out]" -t $DUR -r $FPS \
    -c:v libx264 -preset slow -tune animation -crf $crf -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
    -movflags +faststart "$OUT/Graficos_Valle_Mezquital$suf.mp4"
}
build fill "" 14 & build matte "_matte" 16 & wait
ls -la "$OUT"
