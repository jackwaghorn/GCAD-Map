import { feature, mesh } from 'topojson-client'
import world from './world.json'

export function drawLandCanvas({
  width = 4096,
  ocean, land,
  border, borderWidth = 1.6,
  coast, coastWidth = 2,
  coastGlow, coastGlowBlur = 10,
}) {
  const height = width / 2
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  const px = ([lng, lat]) => [((lng + 180) / 360) * width, ((90 - lat) / 180) * height]

  const unwrap = (ring, closed) => {
    const out = [ring[0].slice()]
    let shift = 0
    for (let i = 1; i < ring.length; i++) {
      const d = ring[i][0] - ring[i - 1][0]
      if (d > 180) shift -= 360
      else if (d < -180) shift += 360
      out.push([ring[i][0] + shift, ring[i][1]])
    }
    const first = out[0], last = out[out.length - 1]
    if (closed && Math.abs(last[0] - first[0]) > 180) {
      const pole = out.reduce((s, p) => s + p[1], 0) / out.length < 0 ? -90 : 90
      out.push([last[0], pole], [first[0], pole])
    }
    return out
  }
  const crosses = ring => ring.some((p, i) => i && Math.abs(p[0] - ring[i - 1][0]) > 180)

  const traceRing = (ring, closed = true) => {
    const runs = crosses(ring) ? [-360, 0, 360].map(o => unwrap(ring, closed).map(([x, y]) => [x + o, y])) : [ring]
    for (const r of runs) {
      r.forEach((pt, i) => {
        const [x, y] = px(pt)
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
      })
    }
  }

  ctx.fillStyle = ocean
  ctx.fillRect(0, 0, width, height)

  const countries = feature(world, world.objects.countries)
  ctx.fillStyle = land
  for (const f of countries.features) {
    const g = f.geometry
    if (!g) continue
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    for (const poly of polys) {
      ctx.beginPath()
      for (const ring of poly) { traceRing(ring); ctx.closePath() }
      ctx.fill('evenodd')
    }
  }
  ctx.strokeStyle = land
  ctx.lineWidth = 1
  for (const f of countries.features) {
    const g = f.geometry
    if (!g) continue
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    ctx.beginPath()
    for (const poly of polys) traceRing(poly[0])
    ctx.stroke()
  }

  if (border) {
    const borders = mesh(world, world.objects.countries, (a, b) => a !== b)
    ctx.strokeStyle = border
    ctx.lineWidth = borderWidth
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (const line of borders.coordinates) traceRing(line, false)
    ctx.stroke()
  }

  if (coast || coastGlow) {
    const coasts = mesh(world, world.objects.countries, (a, b) => a === b)
    const traceCoasts = () => {
      ctx.beginPath()
      for (const line of coasts.coordinates) traceRing(line, false)
    }
    if (coastGlow) {
      ctx.save()
      ctx.strokeStyle = coastGlow
      ctx.shadowColor = coastGlow
      ctx.shadowBlur = coastGlowBlur
      ctx.lineWidth = coastWidth * 2
      traceCoasts()
      ctx.stroke()
      ctx.stroke()
      ctx.restore()
    }
    if (coast) {
      ctx.strokeStyle = coast
      ctx.lineWidth = coastWidth
      traceCoasts()
      ctx.stroke()
    }
  }

  return canvas
}
