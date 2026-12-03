'use strict';
// Loads the geographic bundle built by data/build_geo.py
const WORLD = {};
async function bin(url, T) { const b = await (await fetch(url)).arrayBuffer(); return new T(b); }
async function loadWorld() {
  const g = await (await fetch('data/geo.json')).json();
  Object.assign(WORLD, g);
  const D = g.D;
  WORLD.mexico = new Grid(D.mexico, await bin('data/dem_mexico.i16', Int16Array), await bin('data/mask_mexico_bits.u8', Uint8Array));
  WORLD.region = new Grid(D.region, await bin('data/dem_region.i16', Int16Array), await bin('data/mask_region_bits.u8', Uint8Array), await bin('data/mask_region_glow.u8', Uint8Array));
  WORLD.endho = new Grid(D.endho, await bin('data/dem_endho.i16', Int16Array), await bin('data/mask_endho.u8', Uint8Array));
  WORLD.P = g.P; WORLD.V = g.V;
}
const ll = (lon, lat) => merc(lon, lat);
