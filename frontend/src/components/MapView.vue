<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  addVehicleLayer,
  setVehicles,
  onVehicleClick,
} from '../map/vehicleLayer'
import { addStopsLayer, setStops, onStopHover } from '../map/stopsLayer'
import { applyAtlasStyle } from '../map/atlasStyle'
import { setTargets, frame } from '../map/animator'
import type { Vehicle, TripStop } from '../types'

const props = defineProps<{
  vehicles: Vehicle[]
  center: [number, number]
  stops: TripStop[]
  selectedId: string | null
}>()
const emit = defineEmits<{ select: [id: string] }>()
const mapContainer = ref<HTMLDivElement | null>(null)
const mapError = ref(false)
let map: maplibregl.Map | null = null
let mapLoaded = false
let disposed = false
let rafId = 0
let resizeObserver: ResizeObserver | null = null
let lastFrame = 0
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// Limit GeoJSON work to 30 fps; movement still interpolates between live snapshots.
function animate(now: number) {
  if (map && now - lastFrame >= 33) {
    setVehicles(
      map,
      reducedMotion.matches ? props.vehicles : frame(now),
      props.selectedId,
    )
    lastFrame = now
  }
  rafId = requestAnimationFrame(animate)
}
function resetView() {
  map?.flyTo({
    center: props.center,
    zoom: 10,
    duration: reducedMotion.matches ? 0 : 1200,
  })
}
defineExpose({ resetView })

onMounted(() => {
  map = new maplibregl.Map({
    container: mapContainer.value!,
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: props.center,
    zoom: 10,
  })
  map.addControl(new maplibregl.NavigationControl(), 'top-right')
  map.once('style.load', () => {
    if (map) applyAtlasStyle(map)
  })
  map.on('error', () => {
    if (!mapLoaded) mapError.value = true
  })
  map.on('load', async () => {
    const currentMap = map!
    await addVehicleLayer(currentMap)
    if (disposed) return
    addStopsLayer(currentMap)
    setStops(currentMap, props.stops)
    onVehicleClick(currentMap, (id) => emit('select', id))
    onStopHover(currentMap)
    mapLoaded = true
    mapError.value = false
    setTargets(props.vehicles)
    rafId = requestAnimationFrame(animate)
  })
  resizeObserver = new ResizeObserver(() => map?.resize())
  resizeObserver.observe(mapContainer.value!)
})
watch(
  () => props.vehicles,
  (list) => {
    if (mapLoaded) setTargets(list)
  },
)
watch(
  () => props.stops,
  (stops) => {
    if (mapLoaded && map) setStops(map, stops)
  },
)
watch(() => props.center, resetView)
watch(
  () => props.selectedId,
  (id) => {
    const v = props.vehicles.find((v) => v.id === id)
    if (v && map && !map.getBounds().contains([v.lng, v.lat])) {
      map.flyTo({
        center: [v.lng, v.lat],
        duration: reducedMotion.matches ? 0 : 900,
      })
    }
  },
)
onUnmounted(() => {
  disposed = true
  cancelAnimationFrame(rafId)
  resizeObserver?.disconnect()
  map?.remove()
  map = null
  setTargets([])
})
</script>
<template>
  <div ref="mapContainer" class="map"></div>
  <div v-if="mapError" class="map-error" role="status">
    The basemap could not load. Check your connection and refresh to try again.
  </div>
</template>
<style scoped>
.map {
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
}
.map-error {
  position: absolute;
  top: 160px;
  left: 18px;
  right: 18px;
  max-width: 360px;
  padding: 16px;
  background: var(--paper);
  border: 1px solid var(--line);
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
  z-index: 2;
}
</style>
