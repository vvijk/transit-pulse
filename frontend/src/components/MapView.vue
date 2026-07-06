<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { addVehicleLayer, setVehicles, onVehicleClick } from '../map/vehicleLayer'
import { addStopsLayer, setStops, onStopHover } from '../map/stopsLayer'
import { setTargets, frame } from '../map/animator'
import type { Vehicle, TripStop } from '../types'

// Data comes in from the parent (App.vue) — this component only renders it.
const props = defineProps<{
  vehicles: Vehicle[]
  center: [number, number]
  stops: TripStop[] // stops for the selected vehicle's trip ([] = none)
  selectedId: string | null // the clicked vehicle, drawn larger + ringed
}>()

// Click flows back up to the parent, which decides what "selected" means.
const emit = defineEmits<{ select: [id: string] }>()

const DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark'
const LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const isDark = ref(true) // start in dark mode

// A reference to the <div> below. Vue fills this in once the element exists.
const mapContainer = ref<HTMLDivElement | null>(null)
let map: maplibregl.Map | null = null
let mapLoaded = false
let rafId = 0

// Runs ~60×/sec: draw the interpolated positions for this instant, marking the
// selected vehicle so it renders larger + ringed.
function animate(now: number) {
  if (map) setVehicles(map, frame(now), props.selectedId)
  rafId = requestAnimationFrame(animate)
}

// (Re-)add all our sources + layers. Called on first load and again after a
// theme switch, since setStyle() wipes them. Re-applies the current stops too.
async function setupLayers() {
  await addVehicleLayer(map!)
  addStopsLayer(map!)
  setStops(map!, props.stops)
}

onMounted(() => {
  map = new maplibregl.Map({
    container: mapContainer.value!,                          // where to draw
    style: isDark.value ? DARK_STYLE : LIGHT_STYLE,          // free basemap, no key
    center: props.center, // [lng, lat] of the initial region
    zoom: 10,
  })

  // Built-in zoom (+/-) and compass buttons — no need to build our own.
  map.addControl(new maplibregl.NavigationControl(), 'top-right')

  // Sources/layers can only be added after the style's 'load' event fires.
  // addVehicleLayer is async (it rasterises the mode glyphs on first use), so
  // wait for the layers before wiring clicks or starting the render loop.
  map.on('load', async () => {
    await setupLayers()
    onVehicleClick(map!, (id) => emit('select', id))
    onStopHover(map!)
    mapLoaded = true
    setTargets(props.vehicles) // seed positions
    rafId = requestAnimationFrame(animate) // start the render loop
  })
})

// New snapshot → set new glide targets. The animation loop does the drawing,
// so we don't call setVehicles directly here anymore.
watch(
  () => props.vehicles,
  (list) => {
    if (mapLoaded) setTargets(list)
  },
)

// Selection changed → redraw (or clear) the trip's stops.
watch(
  () => props.stops,
  (s) => {
    if (mapLoaded && map) setStops(map, s)
  },
)

// City changed → smoothly fly the map to the new region's center.
watch(
  () => props.center,
  (c) => map?.flyTo({ center: c, zoom: 10, duration: 1500 }),
)

function toggleTheme() {
  if (!map) return
  isDark.value = !isDark.value
  map.setStyle(isDark.value ? DARK_STYLE : LIGHT_STYLE)
  // setStyle removes our sources + layers, so re-add them once the new style loads.
  map.once('style.load', () => setupLayers())
}

onUnmounted(() => {
  cancelAnimationFrame(rafId) // stop the loop
  map?.remove() // clean up the WebGL context when the component goes away
})
</script>

<template>
  <div ref="mapContainer" class="map"></div>
  <button class="theme-toggle" :title="isDark ? 'Switch to light' : 'Switch to dark'" @click="toggleTheme">
    {{ isDark ? '☀️' : '🌙' }}
  </button>
</template>

<style scoped>
.map {
  width: 100%;
  height: 100vh;
}

.theme-toggle {
  position: absolute;
  bottom: 16px;
  right: 16px;
  z-index: 10;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 8px;
  background: rgba(20, 22, 28, 0.85);
  backdrop-filter: blur(6px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  font-size: 18px;
  cursor: pointer;
}
.theme-toggle:hover {
  background: rgba(40, 44, 54, 0.9);
}
</style>
