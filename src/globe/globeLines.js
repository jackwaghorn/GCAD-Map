import { Vector3, MathUtils } from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { mesh } from 'topojson-client'
import world from './world.json'

const LIFT = 1.0015
const MAX_STEP = MathUtils.degToRad(1.5)

const toVec = ([lng, lat]) => {
  const phi = MathUtils.degToRad(90 - lat)
  const theta = MathUtils.degToRad(lng + 180)
  return new Vector3(-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta))
}

const isSeam = (a, b) =>
  (Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99) || (a[1] < -89.9 && b[1] < -89.9)

function segmentPositions(lines) {
  const out = []
  const p = new Vector3()
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      if (isSeam(line[i - 1], line[i])) continue
      const a = toVec(line[i - 1])
      const b = toVec(line[i])
      const steps = Math.max(1, Math.ceil(a.angleTo(b) / MAX_STEP))
      let prev = a
      for (let s = 1; s <= steps; s++) {
        p.copy(a).lerp(b, s / steps).normalize()
        out.push(prev.x * LIFT, prev.y * LIFT, prev.z * LIFT, p.x * LIFT, p.y * LIFT, p.z * LIFT)
        prev = p.clone()
      }
    }
  }
  return out
}

function makeLines(lines, color, widthPx) {
  const geometry = new LineSegmentsGeometry()
  geometry.setPositions(segmentPositions(lines))
  const material = new LineMaterial({ color, linewidth: widthPx, worldUnits: false })
  const obj = new LineSegments2(geometry, material)
  obj.userData.baseWidth = widthPx
  return obj
}

export function createGlobeLines(style, color) {
  const countries = world.objects.countries
  const borders = makeLines(mesh(world, countries, (a, b) => a !== b).coordinates, color, style.borderPx)
  const coasts = makeLines(mesh(world, countries, (a, b) => a === b).coordinates, color, style.coastPx)
  borders.visible = style.borderPx > 0
  coasts.visible = style.coastPx > 0
  return { borders, coasts }
}

export function fitGlobeLines(lines, { width, height, zoom, widthZoomFactor }) {
  for (const obj of [lines.borders, lines.coasts]) {
    obj.material.resolution.set(width, height)
    obj.material.linewidth = obj.userData.baseWidth * Math.pow(zoom, widthZoomFactor)
  }
}
