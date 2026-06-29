// Owns the "vehicles" source + layer on a MapLibre map.
// Pure rendering logic — knows nothing about Vue, WebSockets, or where data comes from.

import type { Map as MapLibreMap, GeoJSONSource } from 'maplibre-gl'
import type { FeatureCollection, Point } from 'geojson'
import type { Vehicle } from '../types'

const SOURCE_ID = 'vehicles'
const LAYER_ID = 'vehicles'
const ARROW_ID = 'vehicle-arrow'

/** Turn our Vehicle list into the GeoJSON shape MapLibre wants to draw. */
function toFeatureCollection(
  vehicles: Vehicle[],
): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: vehicles.map((v) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [v.lng, v.lat] }, // note: [lng, lat]
      properties: { id: v.id, bearing: v.bearing, speed: v.speed },
    })),
  }
}

/**
 * Draw a small upward-pointing arrow into a canvas and return it as an image.
 * Registered as an SDF so the symbol layer can recolour it per-vehicle (by speed)
 * — SDF icons are tinted by `icon-color`, plain ones can't be.
 */
function makeArrowImage(size = 28): ImageData {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const c = size / 2

  ctx.fillStyle = '#fff' // white mask; actual colour comes from icon-color
  ctx.beginPath()
  ctx.moveTo(c, size * 0.12) // tip, pointing north (bearing 0)
  ctx.lineTo(size * 0.82, size * 0.84) // bottom-right wing
  ctx.lineTo(c, size * 0.66) // inner notch → chevron shape
  ctx.lineTo(size * 0.18, size * 0.84) // bottom-left wing
  ctx.closePath()
  ctx.fill()

  return ctx.getImageData(0, 0, size, size)
}

/**
 * Register the source + layer on the map. Call once, after the map style loads.
 * The source starts empty; feed it data with setVehicles().
 */
export function addVehicleLayer(map: MapLibreMap): void {
  // setStyle() (theme toggle) wipes images/sources, so guard before re-adding.
  if (!map.hasImage(ARROW_ID)) {
    map.addImage(ARROW_ID, makeArrowImage(), { sdf: true })
  }

  map.addSource(SOURCE_ID, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  map.addLayer({
    id: LAYER_ID,
    type: 'symbol',
    source: SOURCE_ID,
    layout: {
      'icon-image': ARROW_ID,
      // Rotate each arrow to its heading; keep it aligned to the map (north-up),
      // not the screen, so headings stay correct if the map is rotated.
      'icon-rotate': ['get', 'bearing'],
      'icon-rotation-alignment': 'map',
      // Grow the icons a touch as you zoom in.
      'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 14, 1.1],
      // Never drop arrows for label-collision reasons — show them all.
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
    paint: {
      // Tint by speed: blue (stopped) → green → amber → red (fast).
      // Missing speed (null) coalesces to 0, i.e. blue.
      'icon-color': [
        'interpolate',
        ['linear'],
        ['coalesce', ['get', 'speed'], 0],
        0, '#3b82f6',
        20, '#22c55e',
        45, '#eab308',
        80, '#ef4444',
      ],
    },
  })
}

/** Replace the layer's data with the latest vehicle positions. */
export function setVehicles(map: MapLibreMap, vehicles: Vehicle[]): void {
  const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
  source?.setData(toFeatureCollection(vehicles))
}

/**
 * Make the arrows clickable. Switches the cursor to a pointer on hover and calls
 * `handler` with the clicked vehicle's id. Call once, after addVehicleLayer.
 *
 * Note this only reports *which* bus was clicked — it doesn't decide what to do
 * with that. The caller (MapView) turns it into a Vue event.
 */
export function onVehicleClick(
  map: MapLibreMap,
  handler: (id: string) => void,
): void {
  // Cursor feedback so it's obvious the icons are clickable.
  map.on('mouseenter', LAYER_ID, () => {
    map.getCanvas().style.cursor = 'pointer'
  })
  map.on('mouseleave', LAYER_ID, () => {
    map.getCanvas().style.cursor = ''
  })

  // MapLibre tells us which feature(s) were under the click for this layer.
  map.on('click', LAYER_ID, (e) => {
    const feature = e.features?.[0]
    if (!feature) return
    const { id } = feature.properties as { id: string }
    handler(id)
  })
}
