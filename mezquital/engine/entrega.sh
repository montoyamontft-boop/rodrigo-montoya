#!/usr/bin/env bash
# Entrega para colocar a mano en After Effects: un archivo con canal alfa por tramo, a 24 fps y 1920×1080,
# cortado según la edición final (los testimonios 5 y 7 parten las secuencias 5 y 7 en dos).
#   ./entrega.sh [nombres...]      ej.: ./entrega.sh 02 05b      (sin nombres = todos)
# CODEC=png (QuickTime PNG con alfa, sin pérdida; por defecto) | prores (ProRes 4444, ~5× más pesado)
set -euo pipefail
cd "$(dirname "$0")"
REPO=$(cd ../.. && pwd)
FPS=24; WORKERS=${WORKERS:-4}; CODEC=${CODEC:-png}
FR=$REPO/build/mezquital/frames_entrega; OUT=${OUT:-$REPO/salida/MG_graficas_alfa}
mkdir -p "$FR" "$OUT"
# nombre  inicio fin (tiempo del documento)  entrada en la edición
ROWS=(
  "01_entra_0m01.9s_la_cuenca          1.9    50.6"
  "02_entra_1m04.0s_riego_y_cosecha    64.0   79.7"
  "03_entra_1m27.6s_el_expediente      87.6   136.1"
  "04_entra_2m26.7s_tula_2021          146.7  168.1"
  "05a_entra_2m52.3s_atotonilco        172.3  181.65"
  "05b_entra_3m09.8s_atotonilco        187.5  200.14"
  "06_entra_3m22.4s_lo_que_no_se_ve    202.4  229.4"
  "07a_entra_4m01.8s_el_ciclo          250.4  256.64"
  "07b_entra_4m15.0s_el_ciclo          268.6  285.6"
  "08_entra_4m37.8s_zona_metropolitana 312.4  329.6"
  "09_cierre                           372.5  380.96"
)
want=("$@")
for row in "${ROWS[@]}"; do
  read -r name a b <<<"$row"
  key=${name%%_*}
  if ((${#want[@]})) && [[ ! " ${want[*]} " == *" $key "* ]]; then continue; fi
  echo "== $name  $a → $b"
  node capture.cjs frames "$FR/$key" "$a" "$b" "$FPS" 1 "$WORKERS"
  if [[ $CODEC == png ]]; then
    ffmpeg -hide_banner -loglevel error -y -framerate $FPS -i "$FR/$key/f%05d.png" -c:v png -pred mixed -compression_level 9 -pix_fmt rgba "$OUT/$name.mov"
  else
    ffmpeg -hide_banner -loglevel error -y -framerate $FPS -i "$FR/$key/f%05d.png" \
      -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le -alpha_bits 16 -vendor apl0 -qscale:v 9 \
      -color_primaries bt709 -color_trc bt709 -colorspace bt709 "$OUT/$name.mov"
  fi
  [[ ${KEEP:-0} == 1 ]] || rm -rf "${FR:?}/$key"
  ls -la "$OUT/$name.mov"
done
