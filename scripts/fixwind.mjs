// d3 fills a polygon whose ring winds the wrong way as the whole sphere minus the polygon. Flip any polygon whose projected area is more than half the sphere.
// usage: node scripts/fixwind.mjs file.json ...   (decor.json or earth slices; rewrites in place)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
// d3 is installed with the website in app/node_modules (run npm install in app/ first)
const { geoEqualEarth, geoPath } = await import(pathToFileURL(createRequire(new URL('../app/package.json', import.meta.url)).resolve('d3')).href);
const path = geoPath(geoEqualEarth()), half = path.area({ type: 'Sphere' }) / 2;
const bad = (p) => path.area({ type: 'Polygon', coordinates: p }) > half;
const flip = (p) => p.map((r) => r.slice().reverse());
const fix = (polys) => polys.map((p) => (bad(p) ? flip(p) : p));
let n = 0;
for (const file of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(file, 'utf8'));
  const before = JSON.stringify(j).length;
  if (Array.isArray(j)) for (const l of j) l.polys = fix(l.polys);   // landforms.json
  else if (j.land && j.lakes) { j.land = fix(j.land); j.lakes = fix(j.lakes); }
  else for (const f of j.features ?? []) if (f.geometry.type === 'MultiPolygon') { const c = fix(f.geometry.coordinates); n += c.filter((p, i) => p !== f.geometry.coordinates[i]).length; f.geometry.coordinates = c; }
  writeFileSync(file, JSON.stringify(j));
}
console.log('flipped', n);
