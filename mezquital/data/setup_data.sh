#!/usr/bin/env bash
# Descarga las fuentes públicas y construye el paquete geográfico que usa el motor (build/mezquital/geo).
# Requisitos: python3 con numpy scipy shapely scikit-image pysheds affine pillow; curl.
#   pip install numpy scipy shapely scikit-image pysheds affine pillow
set -euo pipefail
cd "$(dirname "$0")/../.."
R=build/mezquital/raw; WK=build/mezquital/work; G=build/mezquital/geo
mkdir -p $R/font $R/geo $R/dem $WK $G
GF=https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat
curl -sSf -o $R/font/Montserrat-VF.ttf "$GF/Montserrat%5Bwght%5D.ttf"
curl -sSf -o $R/font/Montserrat-Italic-VF.ttf "$GF/Montserrat-Italic%5Bwght%5D.ttf"
# Marco geoestadístico 2023 (INEGI), municipios por estado
MX=https://raw.githubusercontent.com/PhantomInsights/mexico-geojson/main/2023/states
curl -sSf -o $R/geo/hidalgo.json "$MX/Hidalgo.json"
curl -sSf -o $R/geo/edomex.json "$MX/M%C3%A9xico.json"
curl -sSf -o $R/geo/cdmx.json "$MX/Ciudad%20de%20M%C3%A9xico.json"
curl -sSf -o $R/geo/morelos.json "$MX/Morelos.json"
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_1_states_provinces ne_10m_admin_0_countries ne_10m_rivers_lake_centerlines ne_10m_lakes ne_10m_rivers_north_america; do
  curl -sSf -o $R/geo/$f.geojson "$NE/$f.geojson"
done
# Relieve: teselas Terrarium (AWS Open Data)
python3 -I mezquital/data/fetch_dem.py $R/dem mexico 6 -118.6 14.3 -86.5 32.8
python3 -I mezquital/data/fetch_dem.py $R/dem region 10 -100.25 18.85 -97.85 21.05
python3 -I mezquital/data/fetch_dem.py $R/dem endho 12 -99.50 19.98 -99.20 20.25
# Hidrología derivada del relieve y paquete final
python3 -I mezquital/data/hydro.py $R $WK
python3 -I mezquital/data/hydro2.py $R $WK
python3 -I mezquital/data/build_geo.py $R $WK $G
echo "listo: $G"
