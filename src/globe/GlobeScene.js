import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, SphereGeometry,
  CanvasTexture, SRGBColorSpace, Vector3, MathUtils,
} from 'three'
import { drawLandCanvas } from './landTexture.js'
import { colors, globeStyle } from './theme.js'
import { createGlobeMaterial, createOutline, createHalo, fitLook } from './globeLook.js'
import { createGlobeLines, fitGlobeLines } from './globeLines.js'

const FOV = 30
const TILT_LIMIT = 1.0
const AUTO_SPEED = 0.06
const DEFAULT_TILT = 0.45
const DEFAULT_LNG = -25
const ZOOM_EASE = 12

export function latLngToVector(lat, lng, r = 1) {
  const phi = MathUtils.degToRad(90 - lat)
  const theta = MathUtils.degToRad(lng + 180)
  return new Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta))
}

const spinFor = lng => {
  const v = latLngToVector(0, lng)
  return -Math.atan2(v.x, v.z)
}
const hexToRgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a))
const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export class GlobeScene {
  constructor(container, { onFrame, onBackgroundClick, onInteract, onZoom, reducedMotion = false } = {}) {
    this.container = container
    this.onFrame = onFrame
    this.onBackgroundClick = onBackgroundClick
    this.onInteract = onInteract
    this.onZoom = onZoom
    this.reducedMotion = reducedMotion

    this.renderer = new WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x000000, 0)
    const canvas = this.renderer.domElement
    canvas.style.display = 'block'
    canvas.style.touchAction = 'pan-y'
    container.appendChild(canvas)

    this.scene = new Scene()
    this.camera = new PerspectiveCamera(FOV, 1, 0.1, 100)
    this.globe = new Group()
    this.scene.add(this.globe)

    const style = (this.style = globeStyle)
    const texture = new CanvasTexture(
      drawLandCanvas({
        ocean: colors.ocean,
        land: colors.land,
        coastWidth: style.coastWidth,
        coastGlow: style.coastGlowBlur ? hexToRgba(colors.paper, style.coastGlowAlpha) : null,
        coastGlowBlur: style.coastGlowBlur,
      })
    )
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    this.sphere = new Mesh(new SphereGeometry(1, 128, 96), createGlobeMaterial(texture, style, colors.haze))
    this.globe.add(this.sphere)

    this.lines = createGlobeLines(style, colors.paper)
    this.globe.add(this.lines.borders, this.lines.coasts)

    this.outline = createOutline(style, colors.paper)
    this.halo = createHalo(style, colors.haze)
    this.scene.add(this.halo, this.outline)

    this.spin = spinFor(DEFAULT_LNG)
    this.tilt = DEFAULT_TILT
    this.velocity = { spin: 0, tilt: 0 }
    this.autoFactor = 1
    this.locks = new Set()
    this.focusAnim = null
    this.pins = []
    this.diameterPx = 1
    this.layout = (w, h) => ({ cx: w / 2, cy: h / 2, diameter: Math.min(h * 0.51, w * 0.86) })

    this.zoom = 1
    this.zoomTarget = 1
    this.maxZoom = 2

    this._tmp = new Vector3()
    this._bindPointer(canvas)

    this.running = false
    this._last = 0
    this._loop = this._loop.bind(this)
  }

  setPins(pins) {
    this.pins = pins.map(p => ({ id: p.id, local: latLngToVector(p.lat, p.lng) }))
  }

  lock(reason, on = true) {
    on ? this.locks.add(reason) : this.locks.delete(reason)
  }

  focusOn(lat, lng, duration = 1100) {
    const toSpin = this.spin + wrapAngle(spinFor(lng) - this.spin)
    const toTilt = MathUtils.clamp(MathUtils.degToRad(lat), -TILT_LIMIT, TILT_LIMIT)
    this.velocity.spin = this.velocity.tilt = 0
    this.focusAnim = { fromSpin: this.spin, fromTilt: this.tilt, toSpin, toTilt, t: 0, duration }
    this.lock('focus')
  }

  resize(width, height) {
    if (!width || !height) return
    this.width = width
    this.height = height
    this.renderer.setSize(width, height)
    this.camera.aspect = width / height
    this.base = this.layout(width, height)
    this._applyCamera()
    if (!this.running) this._render()
  }

  setZoom(z, { instant = false } = {}) {
    this.zoomTarget = MathUtils.clamp(z, 1, this.maxZoom)
    if (instant) { this.zoom = this.zoomTarget; if (this.width) this._applyCamera() }
    this.onZoom?.(this.zoomTarget, this.maxZoom)
  }
  zoomBy(factor, opts) {
    this.setZoom(this.zoomTarget * factor, opts)
  }
  setMaxZoom(max) {
    this.maxZoom = Math.max(1, max)
    this.setZoom(this.zoomTarget)
  }

  _applyCamera() {
    const { width, height } = this
    const { cx, cy } = this.base
    const diameter = this.base.diameter * this.zoom
    this.diameterPx = diameter
    const halfFov = MathUtils.degToRad(FOV / 2)
    const alpha = Math.atan(Math.tan(halfFov) * (diameter / height))
    this.camera.position.set(0, 0, 1 / Math.sin(alpha))
    this.camera.lookAt(0, 0, 0)
    this.camera.setViewOffset(width, height, -(cx - width / 2), -(cy - height / 2), width, height)
    this.camera.updateProjectionMatrix()
    fitLook({ outline: this.outline, halo: this.halo, style: this.style, cameraDistance: this.camera.position.z, diameterPx: diameter })
    fitGlobeLines(this.lines, { width, height, zoom: this.zoom, widthZoomFactor: this.style.widthZoomFactor })
  }

  setLayout(layout) {
    this.layout = layout
    if (this.width) this.resize(this.width, this.height)
  }

  start() {
    if (this.running) return
    this.running = true
    this._last = performance.now()
    this._raf = requestAnimationFrame(this._loop)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this._raf)
  }

  dispose() {
    this.stop()
    this._unbindPointer()
    this.sphere.geometry.dispose()
    this.sphere.material.map.dispose()
    this.sphere.material.dispose()
    for (const m of [this.outline, this.halo, this.lines.borders, this.lines.coasts]) { m.geometry.dispose(); m.material.dispose() }
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  _loop(now) {
    if (!this.running) return
    const dt = Math.min((now - this._last) / 1000, 0.05)
    this._last = now
    this._update(dt)
    this._render()
    this._raf = requestAnimationFrame(this._loop)
  }

  _update(dt) {
    if (Math.abs(this.zoomTarget - this.zoom) > 1e-4) {
      this.zoom += (this.zoomTarget - this.zoom) * Math.min(dt * ZOOM_EASE, 1)
      if (Math.abs(this.zoomTarget - this.zoom) < 1e-3) this.zoom = this.zoomTarget
      this._applyCamera()
    }

    if (this.focusAnim) {
      const a = this.focusAnim
      a.t = Math.min(a.t + (dt * 1000) / a.duration, 1)
      const k = easeInOutCubic(a.t)
      this.spin = a.fromSpin + (a.toSpin - a.fromSpin) * k
      this.tilt = a.fromTilt + (a.toTilt - a.fromTilt) * k
      if (a.t >= 1) { this.focusAnim = null; this.lock('focus', false) }
      return
    }

    if (!this.locks.has('drag')) {
      const decay = Math.pow(0.04, dt)
      this.velocity.spin *= decay
      this.velocity.tilt *= decay
      this.spin += this.velocity.spin * dt
      this.tilt = MathUtils.clamp(this.tilt + this.velocity.tilt * dt, -TILT_LIMIT, TILT_LIMIT)
    }

    const target = this.locks.size || this.reducedMotion ? 0 : 1
    this.autoFactor += (target - this.autoFactor) * Math.min(dt * (target ? 1.5 : 6), 1)
    if (this.locks.has('hover') || this.locks.has('panel')) {
      this.velocity.spin *= 0.8
      this.velocity.tilt *= 0.8
    }
    this.spin += (AUTO_SPEED / this.zoom) * this.autoFactor * dt
  }

  _render() {
    this.globe.rotation.set(this.tilt, this.spin, 0)
    this.globe.updateMatrixWorld()
    this.renderer.render(this.scene, this.camera)
    if (this.onFrame && this.width) this.onFrame(this._projectPins())
  }

  _projectPins() {
    const camZ = this.camera.position.z
    const horizon = 1 / camZ
    const out = []
    for (const p of this.pins) {
      const v = this._tmp.copy(p.local).applyMatrix4(this.globe.matrixWorld)
      const facing = v.z - horizon
      v.project(this.camera)
      out.push({
        id: p.id,
        x: (v.x * 0.5 + 0.5) * this.width,
        y: (-v.y * 0.5 + 0.5) * this.height,
        facing,
      })
    }
    return out
  }

  _bindPointer(canvas) {
    let start = null
    let lastX = 0, lastY = 0, lastT = 0
    const touches = new Map()
    let pinch = null
    const touchDist = () => {
      const [a, b] = [...touches.values()]
      return Math.hypot(a.x - b.x, a.y - b.y) || 1
    }

    const down = e => {
      if (e.button !== undefined && e.button !== 0) return
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (touches.size === 2) {
          pinch = { dist: touchDist(), zoom: this.zoomTarget }
          start = null
          this.velocity.spin = this.velocity.tilt = 0
          canvas.setPointerCapture?.(e.pointerId)
          return
        }
      }
      start = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }
      lastX = e.clientX; lastY = e.clientY; lastT = performance.now()
      this.velocity.spin = this.velocity.tilt = 0
      this.focusAnim = null
      this.lock('focus', false)
      this.lock('drag')
      this.onInteract?.()
      canvas.setPointerCapture?.(e.pointerId)
      canvas.style.cursor = 'grabbing'
    }
    const move = e => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch && touches.size >= 2) {
        this.setZoom((pinch.zoom * touchDist()) / pinch.dist, { instant: true })
        return
      }
      if (!start) return
      const now = performance.now()
      const dtS = Math.max((now - lastT) / 1000, 1 / 240)
      const perPx = Math.PI / this.diameterPx
      const dSpin = (e.clientX - lastX) * perPx
      const dTilt = start.touch ? 0 : (e.clientY - lastY) * perPx
      this.spin += dSpin
      this.tilt = MathUtils.clamp(this.tilt + dTilt, -TILT_LIMIT, TILT_LIMIT)
      this.velocity.spin = this.velocity.spin * 0.6 + (dSpin / dtS) * 0.4
      this.velocity.tilt = this.velocity.tilt * 0.6 + (dTilt / dtS) * 0.4
      lastX = e.clientX; lastY = e.clientY; lastT = now
    }
    const up = e => {
      touches.delete(e.pointerId)
      if (pinch) {
        if (touches.size < 2) pinch = null
        start = null
        if (!touches.size) { this.lock('drag', false); canvas.style.cursor = '' }
        return
      }
      if (!start) return
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y)
      if (performance.now() - lastT > 80) this.velocity.spin = this.velocity.tilt = 0
      start = null
      this.lock('drag', false)
      canvas.style.cursor = ''
      if (moved < 5 && e.type === 'pointerup') this.onBackgroundClick?.()
    }

    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    canvas.style.cursor = ''
    this._unbindPointer = () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
    }
  }
}
