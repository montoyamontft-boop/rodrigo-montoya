#!/usr/bin/env bash
# Las 8 gráficas como 8 archivos: QuickTime PNG con alfa, 1920×1080, 24 fps.
# Cada archivo se coloca una sola vez, en su minuto de entrada de la edición final.
# MG5 y MG7 llevan dentro un tramo transparente donde la edición pone un testimonio.
#   ./entrega8.sh [1 2 ... 8]      (sin números = las 8)
set -euo pipefail
cd "$(dirname "$0")"
REPO=$(cd ../.. && pwd)
FPS=24; WORKERS=${WORKERS:-4}
FR=$REPO/build/mezquital/frames8; OUT=${OUT:-$REPO/salida/8_graficas_alfa}
mkdir -p "$FR" "$OUT"
# n  archivo  tramos: inicio:fin (tiempo del documento) o hueco:N (N cuadros transparentes)
ROWS=(
  "1 MG1_entra_0m01.9s_la_cuenca           1.9:50.6"
  "2 MG2_entra_1m04.0s_riego_y_cosecha     64.0:79.7"
  "3 MG3_entra_1m27.6s_el_expediente       87.6:136.1"
  "4 MG4_entra_2m26.7s_tula_2021           146.7:168.1"
  "5 MG5_entra_2m52.3s_atotonilco          172.3:181.65 hueco:195 187.5:200.14"
  "6 MG6_entra_3m22.4s_lo_que_no_se_ve     202.4:229.4"
  "7 MG7_entra_4m01.8s_el_ciclo            250.4:256.64 hueco:167 268.6:285.6"
  "8 MG8_entra_4m37.8s_zona_metropolitana  312.4:329.6"
)
BLANK=$FR/blank.png
[[ -f $BLANK ]] || ffmpeg -hide_banner -loglevel error -y -f lavfi -i "color=c=black@0.0:s=1920x1080,format=rgba" -frames:v 1 "$BLANK"
want=("$@")
for row in "${ROWS[@]}"; do
  read -r n name parts <<<"$row"
  if ((${#want[@]})) && [[ ! " ${want[*]} " == *" $n "* ]]; then continue; fi
  echo "== $name"
  seq=$FR/mg$n; rm -rf "$seq"; mkdir -p "$seq"
  k=0; j=0
  for part in $parts; do
    if [[ $part == hueco:* ]]; then
      for ((i = 0; i < ${part#hueco:}; i++)); do ln -s "$BLANK" "$seq/f$(printf %05d $k).png"; k=$((k + 1)); done
    else
      a=${part%%:*}; b=${part##*:}; tmp=$FR/mg${n}_$j; j=$((j + 1))
      node capture.cjs frames "$tmp" "$a" "$b" "$FPS" 1 "$WORKERS"
      for f in $(ls "$tmp" | sort); do mv "$tmp/$f" "$seq/f$(printf %05d $k).png"; k=$((k + 1)); done
      rmdir "$tmp"
    fi
  done
  ffmpeg -hide_banner -loglevel error -y -framerate $FPS -i "$seq/f%05d.png" -c:v png -pred mixed -compression_level 9 -pix_fmt rgba "$OUT/$name.mov"
  [[ ${KEEP:-0} == 1 ]] || rm -rf "${seq:?}"
  echo "$k cuadros"; ls -la "$OUT/$name.mov"
done
