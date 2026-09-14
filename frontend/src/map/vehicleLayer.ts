// Owns the "vehicles" source + layers on a MapLibre map.
// Pure rendering logic — knows nothing about Vue, WebSockets, or where data comes from.
//
// Each vehicle is drawn as two stacked symbols on the same source:
//   1. a rounded "pin" badge, tinted by delay, whose pointed tail rotates to
//      show heading  (SDF, so icon-color can tint it per-vehicle);
//   2. an upright white Lucide glyph on top showing the transit mode.

import type {
  Map as MapLibreMap,
  GeoJSONSource,
  ExpressionSpecification,
} from 'maplibre-gl'
import type { FeatureCollection, Point } from 'geojson'
import type { Vehicle } from '../types'
import { MODES, modeSvg } from './modeIcons'

const SOURCE_ID = 'vehicles'
const PIN_LAYER_ID = 'vehicles' // the clickable badge layer
const MODE_LAYER_ID = 'vehicles-mode' // the glyph drawn on top
const HIGHLIGHT_LAYER_ID = 'vehicles-highlight' // ring around the selected vehicle
const PIN_ID = 'vehicle-pin'
const MODE_IMAGE_PREFIX = 'vehicle-mode-'

// Drawn at 2× and registered with pixelRatio:2 so icons stay crisp on retina.
const DPR = 2

// Delay → colour ramp, mirrored by the Legend gradient. Seconds, positive =
// late: blue (early) → green (on time) → amber → red (10+ min late).
// A vehicle with no TripUpdate has no `delay` property at all (see
// toFeatureCollection) and falls through to slate grey — "no data" ≠ "on time".
const DELAY_COLOR: ExpressionSpecification = [
  'case',
  ['has', 'delay'],
  [
    'interpolate',
    ['linear'],
    ['get', 'delay'],
    -300, '#648ca3',
    0, '#4f8558',
    240, '#c19a40',
    600, '#b55b45',
  ],
  '#879084',
]

// Icon-size curve over zoom, shared by both layers so the glyph stays centred in
// the badge. The selected vehicle is scaled up ~1.7× to stand out from the pack.
// The zoom `interpolate` must stay top-level (MapLibre forbids nesting it inside
// another expression), so the per-vehicle scaling lives in the output values.
const ICON_SIZE_SEL: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  8, ['case', ['get', 'selected'], 0.85, 0.5],
  13, ['case', ['get', 'selected'], 1.445, 0.85],
  16, ['case', ['get', 'selected'], 1.785, 1.05],
]

const HIGHLIGHT = '#293b31' // forest ink — selection outline

/** Turn our Vehicle list into the GeoJSON shape MapLibre wants to draw. */
function toFeatureCollection(
  vehicles: Vehicle[],
  selectedId: string | null,
): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: vehicles.map((v) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [v.lng, v.lat] }, // note: [lng, lat]
      properties: {
        id: v.id,
        bearing: v.bearing,
        mode: v.mode,
        selected: v.id === selectedId,
        // Omitted (not null) when unknown, so the layer's ['has', 'delay']
        // check can tell "no data" apart from a genuine 0-second delay.
        ...(v.delay != null && { delay: v.delay }),
      },
    })),
  }
}

/**
 * Draw the badge: a filled disc with a triangular tail pointing north.
 * The disc is centred on the canvas, so rotating the icon pivots around the
 * disc and only the tail swings round to point along the heading.
 * Returned as a white SDF mask — the real colour comes from icon-color.
 */
function makePinImage(): ImageData {
  // Canvas is roomy enough above the disc for the tail to clear it noticeably.
  const size = 52 * DPR
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const c = size / 2
  const r = 13 * DPR // disc radius

  ctx.fillStyle = '#fff' // white mask; actual colour comes from icon-color

  // Tail: a triangle from inside the disc up to near the canvas edge, so a clear
  // ~10px pointer sticks out past the disc to mark the heading.
  const spread = (32 * Math.PI) / 180 // half-angle of the tail's base on the disc
  ctx.beginPath()
  ctx.moveTo(c, 3 * DPR) // apex, pointing north
  ctx.lineTo(c - r * Math.sin(spread), c - r * Math.cos(spread))
  ctx.lineTo(c + r * Math.sin(spread), c - r * Math.cos(spread))
  ctx.closePath()
  ctx.fill()

  // Disc.
  ctx.beginPath()
  ctx.arc(c, c, r, 0, Math.PI * 2)
  ctx.fill()

  return ctx.getImageData(0, 0, size, size)
}

/**
 * Rasterise an SVG string to ImageData via an <img> element — the cross-browser
 * way (createImageBitmap doesn't handle SVG blobs in Safari). The glyph is
 * ~18px logical, sized to sit inside the ~26px disc with padding.
 */
function rasterizeSvg(svg: string, px: number): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image(px, px)
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = px
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, px, px)
      resolve(ctx.getImageData(0, 0, px, px))
    }
    img.onerror = () => reject(new Error('SVG rasterize failed'))
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
}

// Pre-rasterise every mode glyph once, then reuse across map styles (theme
// toggle wipes registered images but not this cache). A glyph that fails to
// load is skipped rather than breaking the whole layer.
let glyphCache: Map<string, ImageData> | null = null

async function loadGlyphs(): Promise<Map<string, ImageData>> {
  if (glyphCache) return glyphCache
  const cache = new Map<string, ImageData>()
  await Promise.all(
    MODES.map(async (mode) => {
      try {
        cache.set(mode, await rasterizeSvg(modeSvg(mode, '#fff'), 18 * DPR))
      } catch (err) {
        console.warn(`mode glyph "${mode}" failed to load`, err)
      }
    }),
  )
  glyphCache = cache
  return cache
}

/** (Re-)register the pin + glyph images on the map. Idempotent. */
function registerImages(map: MapLibreMap, glyphs: Map<string, ImageData>): void {
  if (!map.hasImage(PIN_ID)) {
    map.addImage(PIN_ID, makePinImage(), { sdf: true, pixelRatio: DPR })
  }
  for (const [mode, data] of glyphs) {
    const imageId = `${MODE_IMAGE_PREFIX}${mode}`
    if (!map.hasImage(imageId)) map.addImage(imageId, data, { pixelRatio: DPR })
  }
}

/**
 * Register the source + layers on the map. Call once, after the map style loads
 * (and again after setStyle, which wipes them). The source starts empty; feed
 * it data with setVehicles(). Async because the glyphs are rasterised on first use.
 */
export async function addVehicleLayer(map: MapLibreMap): Promise<void> {
  const glyphs = await loadGlyphs()
  registerImages(map, glyphs)

  map.addSource(SOURCE_ID, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  // Under everything: an ink ring around the selected vehicle, so it's easy to
  // pick out regardless of its speed colour. Only the selected feature matches.
  map.addLayer({
    id: HIGHLIGHT_LAYER_ID,
    type: 'circle',
    source: SOURCE_ID,
    filter: ['==', ['get', 'selected'], true],
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 16, 14, 26],
      'circle-color': 'rgba(41, 59, 49, 0.15)',
      'circle-stroke-color': HIGHLIGHT,
      'circle-stroke-width': 2.5,
    },
  })

  // Bottom: the delay-tinted badge, tail rotated to the vehicle's heading.
  map.addLayer({
    id: PIN_LAYER_ID,
    type: 'symbol',
    source: SOURCE_ID,
    layout: {
      'icon-image': PIN_ID,
      'icon-rotate': ['get', 'bearing'],
      // Keep the tail aligned to the map (north-up), not the screen, so headings
      // stay correct when the map is rotated.
      'icon-rotation-alignment': 'map',
      'icon-size': ICON_SIZE_SEL,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
    paint: {
      'icon-color': DELAY_COLOR,
    },
  })

  // Top: the upright mode glyph. No rotation — it stays readable as the badge
  // beneath it turns. Falls back to the 'other' dot for unknown modes.
  map.addLayer({
    id: MODE_LAYER_ID,
    type: 'symbol',
    source: SOURCE_ID,
    layout: {
      'icon-image': ['concat', MODE_IMAGE_PREFIX, ['coalesce', ['get', 'mode'], 'other']],
      'icon-size': ICON_SIZE_SEL,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  })
}

/** Replace the layers' data with the latest vehicle positions. */
export function setVehicles(
  map: MapLibreMap,
  vehicles: Vehicle[],
  selectedId: string | null = null,
): void {
  const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
  source?.setData(toFeatureCollection(vehicles, selectedId))
}

/**
 * Make the badges clickable. Switches the cursor to a pointer on hover and calls
 * `handler` with the clicked vehicle's id. Call once, after addVehicleLayer.
 *
 * Bound to the pin layer (the full badge area) — clicking the glyph on top still
 * lands here since the pin sits directly beneath it.
 *
 * Note this only reports *which* vehicle was clicked — it doesn't decide what to
 * do with that. The caller (MapView) turns it into a Vue event.
 */
export function onVehicleClick(
  map: MapLibreMap,
  handler: (id: string) => void,
): void {
  // Cursor feedback so it's obvious the icons are clickable.
  map.on('mouseenter', PIN_LAYER_ID, () => {
    map.getCanvas().style.cursor = 'pointer'
  })
  map.on('mouseleave', PIN_LAYER_ID, () => {
    map.getCanvas().style.cursor = ''
  })

  // MapLibre tells us which feature(s) were under the click for this layer.
  map.on('click', PIN_LAYER_ID, (e) => {
    const feature = e.features?.[0]
    if (!feature) return
    const { id } = feature.properties as { id: string }
    handler(id)
  })
}
