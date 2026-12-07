import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { quantize } from 'topojson-client'
import { presimplify, simplify, quantile, filter, filterWeight, sphericalRingArea, sphericalTriangleArea } from 'topojson-simplify'

const KEEP = 0.12
const MIN_AREA_KM2 = 2500

const EARTH_AREA_KM2 = 510_072_000
const require = createRequire(import.meta.url)
const src = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'))

const world = { ...src, objects: { countries: src.objects.countries } }

let t = presimplify(world, sphericalTriangleArea)
t = simplify(t, quantile(t, KEEP))
t = filter(t, filterWeight(t, (MIN_AREA_KM2 / EARTH_AREA_KM2) * 4 * Math.PI, sphericalRingArea))

t.arcs = t.arcs.map(arc => arc.map(([x, y]) => [x, y]))
for (const g of t.objects.countries.geometries) g.properties = { name: g.properties?.name }
t = quantize(t, 2e4)

const out = new URL('../src/globe/world.json', import.meta.url)
writeFileSync(out, JSON.stringify(t))

const points = topo => topo.arcs.reduce((n, a) => n + a.length, 0)
console.log(`points: ${points(src)} → ${points(t)}   size: ${(JSON.stringify(t).length / 1024).toFixed(0)} KB`)
