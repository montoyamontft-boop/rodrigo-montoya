#!/usr/bin/env bash
# Preview de revisión: la línea final completa (0:00–6:20.96) en 720p, con los gráficos en su tiempo,
# negro donde no hay gráfico y el tiempo de la línea final abajo a la derecha.
# Usa los MG_<id>_fill.mp4 que deja render.sh. Oculta los gráficos durante los testimonios 2 y 7.
set -euo pipefail
cd "$(dirname "$0")"
REPO=$(cd ../.. && pwd); OUT=${OUT:-$REPO/build/mezquital/out}
FONT=$REPO/build/mezquital/raw/font/Montserrat-VF.ttf
DUR=380.96; FPS=30000/1001
mapfile -t SEQ < <(grep -oE "const S[0-9]+ = \{ id: '[a-z0-9_]+', a: [0-9.]+, b: [0-9.]+ \}" seqs.js | sed -E "s/.*id: '([^']+)', a: ([0-9.]+), b: ([0-9.]+).*/\1 \2 \3/")
declare -A CUT=([s5]="181.2,187.5" [s7]="255.7,268.6")
inputs=(-f lavfi -i "color=black:s=1280x720:r=$FPS:d=$DUR")
fc=""; prev="0:v"; k=1
for row in "${SEQ[@]}"; do
  read -r id a b <<<"$row"; f="$OUT/MG_${id}_fill.mp4"; [[ -f $f ]] || continue
  inputs+=(-i "$f")
  en=""; [[ -n ${CUT[$id]:-} ]] && en=":enable='not(between(t,${CUT[$id]}))'"
  fc+="[$k:v]scale=1280:720:flags=lanczos,setpts=PTS-STARTPTS+$a/TB[v$k];[$prev][v$k]overlay=eof_action=pass$en[o$k];"
  prev="o$k"; k=$((k+1))
done
fc+="[$prev]drawtext=fontfile=$FONT:text='%{pts\\:hms}':x=w-tw-28:y=h-th-22:fontsize=18:fontcolor=white@0.55,format=yuv420p[out]"
ffmpeg -hide_banner -loglevel error -y "${inputs[@]}" -filter_complex "$fc" -map "[out]" -t $DUR \
  -c:v libx264 -preset medium -crf 23 -movflags +faststart "$OUT/MG_preview_linea_final_720p.mp4"
ls -la "$OUT/MG_preview_linea_final_720p.mp4"
