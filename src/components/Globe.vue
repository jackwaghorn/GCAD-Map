<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { GlobeScene } from '../globe/GlobeScene.js'
import OfficePanel from './OfficePanel.vue'
import SearchBox from './SearchBox.vue'

const props = defineProps({ dataUrl: String })

const root = ref(null)
const stage = ref(null)
const groups = ref([])
const pinState = reactive({})
const hoveredId = ref(null)
const selectedId = ref(null)
const selectedGroup = computed(() => groups.value.find(g => g.id === selectedId.value) || null)
const cycleOrder = computed(() => [...groups.value].sort((a, b) => a.name.localeCompare(b.name)))

const anchors = {}
const labelEls = {}
const labelSize = {}

let scene, resizeObs, visObs, reducedMotion
const MOBILE_BREAKPOINT = 768

const DOT_SHOW = 0.03, DOT_HIDE = 0.0
const LABEL_SHOW = 0.16, LABEL_HIDE = 0.1
const LABEL_GAP = 6
const LABEL_PAD = 2

function groupOffices(offices) {
  const byPlace = new Map()
  for (const o of offices) {
    if (typeof o.lat !== 'number' || typeof o.lng !== 'number') continue
    const id = `${o.lat.toFixed(3)},${o.lng.toFixed(3)}`
    const name = o.city && o.city !== 'Nationwide' ? o.city : o.country
    if (!byPlace.has(id)) byPlace.set(id, { id, name, lat: o.lat, lng: o.lng, offices: [] })
    const g = byPlace.get(id)
    if (name.length < g.name.length) g.name = name
    g.offices.push(o)
  }
  return [...byPlace.values()]
}

const dotRadius = g => (g.offices.length > 1 ? 9 : 4)
const isActive = g => g.offices.some(o => o.active2026)

function measureLabels() {
  for (const g of groups.value) {
    const el = labelEls[g.id]
    if (el) labelSize[g.id] = { w: el.offsetWidth, h: el.offsetHeight }
  }
}

function onFrame(projected) {
  const candidates = []
  for (const p of projected) {
    const anchor = anchors[p.id]
    if (anchor) anchor.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`

    const prev = pinState[p.id] || 0
    const dotOn = p.facing > (prev ? DOT_HIDE : DOT_SHOW)
    const forced = p.id === hoveredId.value || p.id === selectedId.value
    if (dotOn && (forced || p.facing > (prev === 2 ? LABEL_HIDE : LABEL_SHOW))) {
      const count = groupById.get(p.id)?.offices.length || 1
      const active = isActive(groupById.get(p.id)) ? 0.1 : 0
      const score = (forced ? 100 : 0) + (prev === 2 ? 0.35 : 0) + active + Math.min(count - 1, 4) * 0.05 + p.facing
      candidates.push({ p, score })
    }
    p.next = dotOn ? 1 : 0
  }

  candidates.sort((a, b) => b.score - a.score)
  const placed = []
  for (const { p } of candidates) {
    const g = groupById.get(p.id)
    const size = labelSize[p.id] || { w: 60, h: 20 }
    const x1 = p.x + dotRadius(g) + LABEL_GAP - LABEL_PAD
    const box = { x1, x2: x1 + size.w + LABEL_PAD * 2, y1: p.y - size.h / 2 - LABEL_PAD, y2: p.y + size.h / 2 + LABEL_PAD }
    if (placed.some(b => box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1)) continue
    placed.push(box)
    p.next = 2
  }

  for (const p of projected) if (pinState[p.id] !== p.next) pinState[p.id] = p.next
}

let groupById = new Map()

const layoutFor = (w, h) =>
  w >= MOBILE_BREAKPOINT
    ? { cx: w * 0.684, cy: h * 0.5, diameter: Math.min(h * 0.6, w * 0.5) }
    : { cx: w * 0.5, cy: h * 0.64, diameter: Math.min(w * 0.88, h * 0.5) }

const showHint = ref(true)
const hintPos = ref(null)
const hideHint = () => { showHint.value = false }

const ZOOM_LIMIT = 2.5
const ZOOM_STEP = 1.35
const column = ref(null)
const zoom = ref(1)
const maxZoom = ref(1)
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const zoomKey = isMac ? '⌘' : 'Ctrl'
const showZoomTip = ref(false)
let zoomTipTimer

function onZoom(z, max) {
  zoom.value = z
  maxZoom.value = max
}
function zoomBy(f) {
  hideHint()
  scene?.zoomBy(f)
}

function fitMaxZoom(width, height) {
  const { cx, cy, diameter } = layoutFor(width, height)
  const col = column.value?.getBoundingClientRect()
  const sec = root.value?.getBoundingClientRect()
  if (!col || !sec) return
  const gap = 24
  let room
  if (width >= MOBILE_BREAKPOINT) {
    room = cx - (col.right - sec.left) - gap
  } else {
    const title = column.value.querySelector('h2').getBoundingClientRect()
    room = cy - (title.bottom - sec.top) - 70 - gap
  }
  scene?.setMaxZoom(Math.min(ZOOM_LIMIT, room / (diameter / 2)))
}

function overGlobe(e) {
  const sec = root.value.getBoundingClientRect()
  const { cx, cy, diameter } = layoutFor(sec.width, sec.height)
  return Math.hypot(e.clientX - sec.left - cx, e.clientY - sec.top - cy) < (diameter * zoom.value) / 2
}

function onWheel(e) {
  if (column.value?.contains(e.target)) return
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault()
    const dy = Math.max(-60, Math.min(60, e.deltaY))
    zoomBy(Math.exp(-dy * 0.006))
  } else if (overGlobe(e) && maxZoom.value > 1) {
    showZoomTip.value = true
    clearTimeout(zoomTipTimer)
    zoomTipTimer = setTimeout(() => (showZoomTip.value = false), 1400)
  }
}

let gestureScale = 1
const onGestureStart = e => { if (!column.value?.contains(e.target)) { e.preventDefault(); gestureScale = 1 } }
const onGestureChange = e => {
  if (column.value?.contains(e.target)) return
  e.preventDefault()
  zoomBy(e.scale / gestureScale)
  gestureScale = e.scale
}

function hoverStart(g, e) {
  if (e?.pointerType === 'touch') return
  hoveredId.value = g.id
  scene?.lock('hover', true)
}
function hoverEnd(g, e) {
  if (e?.pointerType === 'touch') return
  if (hoveredId.value === g.id) hoveredId.value = null
  scene?.lock('hover', false)
}
function select(g) {
  hideHint()
  selectedId.value = g.id
  scene?.lock('panel', true)
  scene?.focusOn(g.lat, g.lng)
}
function step(dir) {
  const list = cycleOrder.value
  const i = list.findIndex(g => g.id === selectedId.value)
  if (i >= 0) select(list[(i + dir + list.length) % list.length])
}
function closePanel() {
  if (!selectedId.value) return
  selectedId.value = null
  scene?.lock('panel', false)
}
const onKey = e => { if (e.key === 'Escape') closePanel() }

onMounted(async () => {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  scene = new GlobeScene(stage.value, { onFrame, onBackgroundClick: closePanel, onInteract: hideHint, onZoom, reducedMotion })
  scene.setLayout(layoutFor)

  resizeObs = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect
    scene.resize(width, height)
    const { cx, cy, diameter } = layoutFor(width, height)
    hintPos.value = { x: cx, y: cy + diameter / 2 + Math.max(diameter * 0.1, 28) }
    measureLabels()
    fitMaxZoom(width, height)
  })
  resizeObs.observe(root.value)

  root.value.addEventListener('wheel', onWheel, { passive: false })
  root.value.addEventListener('gesturestart', onGestureStart, { passive: false })
  root.value.addEventListener('gesturechange', onGestureChange, { passive: false })

  visObs = new IntersectionObserver(([entry]) => (entry.isIntersecting ? scene.start() : scene.stop()))
  visObs.observe(root.value)

  window.addEventListener('keydown', onKey)

  const offices = await (await fetch(props.dataUrl)).json()
  groups.value = groupOffices(offices)
  groupById = new Map(groups.value.map(g => [g.id, g]))
  scene.setPins(groups.value)

  await nextTick()
  measureLabels()
  document.fonts?.ready.then(() => {
    measureLabels()
    if (root.value) fitMaxZoom(root.value.clientWidth, root.value.clientHeight)
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  root.value?.removeEventListener('wheel', onWheel)
  root.value?.removeEventListener('gesturestart', onGestureStart)
  root.value?.removeEventListener('gesturechange', onGestureChange)
  clearTimeout(zoomTipTimer)
  resizeObs?.disconnect()
  visObs?.disconnect()
  scene?.dispose()
})
</script>

<template>
  <section
    ref="root"
    class="nm:relative nm:overflow-hidden nm:bg-ink nm:font-manrope nm:text-paper nm:min-h-[max(100vh,56.25vw)] nm:select-none"
  >
    <div class="nmg-bg" aria-hidden="true" />

    <div ref="stage" class="nm:absolute nm:inset-0" />

    <div class="nm:pointer-events-none nm:absolute nm:inset-0" aria-label="Night mayor offices">
      <div
        v-for="g in groups"
        :key="g.id"
        :ref="el => (anchors[g.id] = el)"
        class="nmg-anchor"
        :class="{ 'is-raised': g.id === hoveredId || g.id === selectedId }"
      >
        <button
          type="button"
          class="nmg-pin"
          :class="{
            'is-on': pinState[g.id] >= 1,
            'has-label': pinState[g.id] === 2,
            'is-hover': g.id === hoveredId,
            'is-active': g.id === selectedId,
            'is-inactive': !isActive(g),
          }"
          :style="{ '--r': dotRadius(g) + 'px' }"
          :tabindex="pinState[g.id] >= 1 ? 0 : -1"
          :aria-label="`${g.name}: ${g.offices.length} office${g.offices.length > 1 ? 's' : ''}${isActive(g) ? '' : ' (inactive)'}`"
          @pointerenter="hoverStart(g, $event)"
          @pointerleave="hoverEnd(g, $event)"
          @focus="hoverStart(g)"
          @blur="hoverEnd(g)"
          @click="select(g)"
        >
          <span class="nmg-dot">{{ g.offices.length > 1 ? g.offices.length : '' }}</span>
          <span :ref="el => (labelEls[g.id] = el)" class="nmg-label">{{ g.name }}</span>
        </button>
      </div>
    </div>

    <Transition name="nmg-hint" type="transition">
      <div
        v-if="showHint && hintPos"
        class="nmg-hint"
        :style="{ left: hintPos.x + 'px', top: hintPos.y + 'px' }"
        aria-hidden="true"
      >
        <svg width="24" height="24" viewBox="0 0 30 30" fill="none">
          <g clip-path="url(#nmg-drag-clip)">
            <path
              d="M17.8127 7.50003L15.0001 4.6875L12.1876 7.50003M15.0001 4.6875V11.2501M7.50007 17.8126L4.68754 15.0001L7.50007 12.1876M4.68754 15.0001H11.2501M22.5002 17.8126L25.3127 15.0001L22.5002 12.1876M25.3127 15.0001H18.7502M17.8127 22.5002L15.0001 25.3127L12.1876 22.5002M15.0001 25.3127V18.7501"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="square"
            />
          </g>
          <defs>
            <clipPath id="nmg-drag-clip">
              <rect width="21.2134" height="21.2134" fill="white" transform="translate(15.0001) rotate(45)" />
            </clipPath>
          </defs>
        </svg>
        <span>Drag to rotate</span>
      </div>
    </Transition>

    <Transition name="nmg-fade-quick">
      <div v-if="showZoomTip" class="nmg-zoom-tip" aria-hidden="true">{{ zoomKey }} + scroll to zoom</div>
    </Transition>

    <div class="nmg-controls">
      <ul class="nmg-legend" aria-label="Key">
        <li><span class="nmg-legend-dot" />Active</li>
        <li><span class="nmg-legend-dot is-inactive" />Inactive</li>
      </ul>
      <div v-if="maxZoom > 1.01" class="nmg-zoom" role="group" aria-label="Zoom">
        <button type="button" class="nmg-zoom-btn" aria-label="Zoom in" :disabled="zoom >= maxZoom - 0.01" @click="zoomBy(ZOOM_STEP)">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="currentColor" stroke-width="1.2" /></svg>
        </button>
        <button type="button" class="nmg-zoom-btn" aria-label="Zoom out" :disabled="zoom <= 1.01" @click="zoomBy(1 / ZOOM_STEP)">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 7h12" stroke="currentColor" stroke-width="1.2" /></svg>
        </button>
      </div>
    </div>

    <div
      ref="column"
      class="nm:pointer-events-none nm:absolute nm:z-10 nm:flex nm:flex-col nm:left-[5%] nm:right-[5%] nm:top-[5%] nm:bottom-[4%] nm:md:left-[2.65%] nm:md:right-auto nm:md:top-[42%] nm:md:bottom-[10%] nm:md:w-max"
    >
      <h2 class="nm:m-0 nm:p-0 nm:text-paper nm:font-manrope nm:normal-case nm:flex-none nm:text-[2rem] nm:md:text-[3.4vw] nm:font-light nm:leading-none nm:tracking-[-0.01em]">
        <span class="nm:block">Nighttime Advocacy</span>
        <span class="nm:block">Around the world</span>
      </h2>

      <div class="nmg-slot nm:mt-[1.4rem] nm:flex nm:flex-1 nm:min-h-0 nm:flex-col">
        <Transition name="nmg-ui" mode="out-in" :duration="{ enter: 1000, leave: 300 }">
          <OfficePanel
            v-if="selectedGroup"
            key="panel"
            :group="selectedGroup"
            @close="closePanel"
            @prev="step(-1)"
            @next="step(1)"
          />
          <SearchBox v-else key="search" :groups="groups" @select="select" />
        </Transition>
      </div>
    </div>
  </section>
</template>

<style scoped>
.nmg-controls {
  position: absolute;
  z-index: 10;
  right: 2.65%;
  bottom: 10%;
  display: flex;
  align-items: flex-end;
  gap: 1.25rem;
  pointer-events: none;
}
@media (max-width: 767px) {
  .nmg-controls { right: 5%; bottom: 4%; }
}
.nmg-legend {
  margin: 0;
  padding: 0;
  list-style: none;
  padding: 0.55rem 0.7rem;
  font-size: 13px;
  line-height: 1;
  color: rgb(255 255 255 / 0.8);
  background: rgb(24 24 24 / 0.6);
  border-radius: 3px;
}
.nmg-legend li { display: flex; align-items: center; gap: 0.45rem; margin: 0; padding: 0; }
.nmg-legend li + li { margin-top: 0.6rem; }
.nmg-legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--nm-color-accent);
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.7);
}
.nmg-legend-dot.is-inactive { background: var(--nm-color-inactive); }

.nmg-zoom { display: flex; flex-direction: column; gap: 0.5rem; pointer-events: auto; }
.nmg-zoom-btn {
  all: unset;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border: 1px solid var(--nm-color-paper);
  background: rgb(24 24 24 / 0.6);
  color: var(--nm-color-paper);
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s, opacity 0.2s;
}
.nmg-zoom-btn:hover:not(:disabled) { background: var(--nm-color-paper); color: var(--nm-color-ink); }
.nmg-zoom-btn:disabled { opacity: 0.3; cursor: default; }
.nmg-zoom-btn:focus-visible { outline: 1px solid var(--nm-color-accent); outline-offset: 2px; }

.nmg-zoom-tip {
  position: absolute;
  z-index: 11;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  padding: 0.6rem 1rem;
  background: rgb(24 24 24 / 0.82);
  border: 1px solid rgb(255 255 255 / 0.35);
  font-size: 14px;
  color: var(--nm-color-paper);
  white-space: nowrap;
  pointer-events: none;
}
@media (min-width: 768px) {
  .nmg-zoom-tip { left: 68.4%; }
}
.nmg-fade-quick-enter-active, .nmg-fade-quick-leave-active { transition: opacity 0.25s ease; }
.nmg-fade-quick-enter-from, .nmg-fade-quick-leave-to { opacity: 0; }

.nmg-hint {
  position: absolute;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 15px;
  line-height: 1;
  color: var(--nm-color-paper);
  white-space: nowrap;
  pointer-events: none;
  animation: nmg-hint-in 0.8s 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
}
@keyframes nmg-hint-in {
  from { opacity: 0; transform: translateY(6px); }
}
.nmg-hint-leave-active { transition: opacity 0.5s ease, transform 0.5s ease; }
.nmg-hint-leave-to { opacity: 0; transform: translateY(4px); }
@media (prefers-reduced-motion: reduce) { .nmg-hint { animation: none; } }

.nmg-bg {
  --glow: var(--nm-color-glow);
  --ink: var(--nm-color-ink);
  --glow-strength: 25%;
  --glow-width: 72%;
  --glow-height: 64%;
  --glow-y: 97%;
  --bottom-fade: 12%;

  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(to top, var(--ink) 0%, transparent var(--bottom-fade)),
    radial-gradient(
      ellipse var(--glow-width) var(--glow-height) at 50% var(--glow-y),
      color-mix(in srgb, var(--glow) var(--glow-strength), var(--ink)) 0%,
      color-mix(in srgb, var(--glow) calc(var(--glow-strength) * 0.62), var(--ink)) 28%,
      color-mix(in srgb, var(--glow) calc(var(--glow-strength) * 0.25), var(--ink)) 60%,
      transparent 100%
    ),
    radial-gradient(
      ellipse calc(var(--glow-width) * 1.35) calc(var(--glow-height) * 1.45) at 50% 100%,
      color-mix(in srgb, var(--glow) calc(var(--glow-strength) * 0.3), var(--ink)) 0%,
      transparent 75%
    ),
    var(--ink);
}
.nmg-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0.035;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

.nmg-slot { width: 0; min-width: 100%; }

.nmg-ui-enter-active { transition: opacity 0.3s ease, clip-path 0.7s cubic-bezier(0.16, 1, 0.3, 1); }
.nmg-ui-leave-active { transition: opacity 0.2s ease, clip-path 0.3s cubic-bezier(0.7, 0, 0.84, 0); }
.nmg-ui-enter-from,
.nmg-ui-leave-to { opacity: 0; }
.nmg-panel.nmg-ui-enter-from,
.nmg-panel.nmg-ui-leave-to { opacity: 1; clip-path: inset(0 0 100% 0); }
.nmg-panel.nmg-ui-enter-to,
.nmg-panel.nmg-ui-leave-from { clip-path: inset(0 0 0 0); }

.nmg-ui-enter-active :deep(.nmg-row) {
  transition: opacity 0.4s ease, transform 0.55s cubic-bezier(0.16, 1, 0.3, 1);
  transition-delay: calc(0.1s + var(--i, 0) * 0.045s);
}
.nmg-ui-enter-from :deep(.nmg-row) { opacity: 0; transform: translateY(6px); }

@media (prefers-reduced-motion: reduce) {
  .nmg-ui-enter-active, .nmg-ui-leave-active, .nmg-ui-enter-active :deep(.nmg-row) { transition: opacity 0.2s; transition-delay: 0s; }
  .nmg-panel.nmg-ui-enter-from, .nmg-panel.nmg-ui-leave-to { clip-path: none; opacity: 0; }
}

.nmg-anchor {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  will-change: transform;
}
.nmg-anchor.is-raised { z-index: 2; }

.nmg-pin {
  all: unset;
  --pin: var(--nm-color-accent);
  box-sizing: border-box;
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  transform: translate(calc(-1 * var(--r)), -50%);
  cursor: pointer;
  pointer-events: none;
  font-family: inherit;
}
.nmg-pin.is-inactive { --pin: var(--nm-color-inactive); }
.nmg-pin.is-on { pointer-events: auto; }

.nmg-dot {
  flex: none;
  display: grid;
  place-items: center;
  width: calc(var(--r) * 2);
  height: calc(var(--r) * 2);
  border-radius: 50%;
  background: var(--pin);
  box-shadow:
    0 0 0 1px rgb(255 255 255 / 0.7),
    0 0 8px 1px color-mix(in srgb, var(--pin) 45%, transparent);
  color: var(--nm-color-paper);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  transform: scale(0);
  transition: transform 0.18s ease-in;
}
.nmg-pin.is-on .nmg-dot {
  transform: scale(1);
  transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.nmg-pin.is-hover .nmg-dot,
.nmg-pin.is-active .nmg-dot { transform: scale(1.25); }

.nmg-label {
  padding: 2px 6px;
  border-radius: 3px;
  background: rgb(255 255 255 / 0.72);
  color: var(--pin);
  font-size: 14px;
  line-height: 1.25;
  white-space: nowrap;
  outline: 1px solid transparent;
  outline-offset: 0;
  transform: scale(0);
  transform-origin: left center;
  transition: transform 0.18s ease-in, outline-color 0.2s, background-color 0.2s;
}
.nmg-pin.has-label .nmg-label {
  transform: scale(1);
  transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) 0.05s, outline-color 0.2s, background-color 0.2s;
}
.nmg-pin.is-hover .nmg-label,
.nmg-pin.is-active .nmg-label,
.nmg-pin:focus-visible .nmg-label {
  outline-color: var(--pin);
  background: var(--nm-color-paper);
}

@media (prefers-reduced-motion: reduce) {
  .nmg-dot, .nmg-label, .nmg-pin.is-on .nmg-dot, .nmg-pin.has-label .nmg-label { transition: none; }
}
</style>
