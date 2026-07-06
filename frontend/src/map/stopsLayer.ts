// Owns the "trip-stops" source + layers — the stop list for the selected
// vehicle's trip, drawn as a connecting line plus a dot (and label) per stop.
// One source holds both geometries; layers filter by $type.

import { Popup } from 'maplibre-gl'
import type { Map as MapLibreMap, GeoJSONSource } from 'maplibre-gl'
import type { FeatureCollection, Point } from 'geojson'
import type { TripStop } from '../types'

const SOURCE_ID = 'trip-stops'
const LINE_ID = 'trip-stops-line'
const DOT_ID = 'trip-stops-dot'
const LABEL_ID = 'trip-stops-label'

const ACCENT = '#38bdf8' // sky-400 — distinct from the speed ramp on the vehicles

/** Build line + point features from the ordered stops. Empty in → empty out. */
function toFeatureCollection(stops: TripStop[]): FeatureCollection {
  if (stops.length === 0) return { type: 'FeatureCollection', features: [] }

  const coords = stops.map((s) => [s.lon, s.lat])
  const last = stops.length - 1

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: coords },
        properties: {},
      },
      ...stops.map((s, i) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
        // Endpoints (origin/destination) are drawn larger and always labelled.
        // departure feeds the hover tooltip (most intermediate labels are
        // thinned out by collision detection, so hover is how you read them).
        properties: {
          name: s.name,
          departure: s.departure,
          endpoint: i === 0 || i === last,
        },
      })),
    ],
  }
}

/**
 * Register the trip-stops source + layers, beneath the vehicle layers so the
 * vehicles stay on top and clickable. Call after addVehicleLayer (and again
 * after setStyle, which wipes sources/layers). Idempotent-safe per style.
 */
export function addStopsLayer(map: MapLibreMap): void {
  map.addSource(SOURCE_ID, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  // The connecting path between consecutive stops (straight segments — we don't
  // load the 3 GB shapes.txt geometry).
  map.addLayer(
    {
      id: LINE_ID,
      type: 'line',
      source: SOURCE_ID,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ACCENT,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2, 14, 4],
        'line-opacity': 0.75,
      },
    },
    'vehicles', // insert below the vehicle badge layer
  )

  // A dot per stop; endpoints a touch bigger.
  map.addLayer(
    {
      id: DOT_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['zoom'],
          8, ['case', ['get', 'endpoint'], 4, 2.5],
          14, ['case', ['get', 'endpoint'], 7, 4.5],
        ],
        'circle-color': '#fff',
        'circle-stroke-color': ACCENT,
        'circle-stroke-width': 2,
      },
    },
    'vehicles',
  )

  // Stop names. Endpoints always show; intermediate names appear as room allows
  // (collision detection thins them out) and only once zoomed in.
  map.addLayer(
    {
      id: LABEL_ID,
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['==', ['geometry-type'], 'Point'],
      layout: {
        'text-field': ['get', 'name'],
        // A font the OpenFreeMap styles actually ship; the MapLibre default
        // (Open Sans) isn't in their glyphs, so labels would silently vanish.
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-offset': [0, 1.1],
        'text-anchor': 'top',
        'text-allow-overlap': ['get', 'endpoint'],
        'text-ignore-placement': false,
        'symbol-sort-key': ['case', ['get', 'endpoint'], 0, 1], // endpoints win
        'text-optional': true,
      },
      paint: {
        'text-color': '#e2e8f0',
        'text-halo-color': '#0f172a',
        'text-halo-width': 1.4,
      },
      minzoom: 9,
    },
    'vehicles',
  )
}

/** Replace the drawn stops (pass [] to clear). */
export function setStops(map: MapLibreMap, stops: TripStop[]): void {
  const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
  source?.setData(toFeatureCollection(stops))
}

/**
 * Show a tooltip with the stop's name (+ scheduled departure) while hovering
 * its dot. Call once, after the first addStopsLayer — the handlers are bound
 * to the layer *id*, so they survive setStyle/re-add cycles.
 */
export function onStopHover(map: MapLibreMap): void {
  const popup = new Popup({
    closeButton: false,
    closeOnClick: false,
    className: 'stop-tip',
    offset: 10,
  })

  // mousemove (not mouseenter) so the tooltip follows onto the next dot when
  // two stops are close enough that the pointer never leaves the layer.
  map.on('mousemove', DOT_ID, (e) => {
    const feature = e.features?.[0]
    if (!feature) return
    const { name, departure } = feature.properties as {
      name: string
      departure: string | null
    }

    // Built as DOM (not HTML strings) so stop names can't inject markup.
    const el = document.createElement('div')
    const title = el.appendChild(document.createElement('strong'))
    title.textContent = name
    if (departure) {
      const time = el.appendChild(document.createElement('span'))
      time.className = 'stop-tip-time'
      time.textContent = departure.slice(0, 5) // "HH:MM:SS" → "HH:MM"
    }

    const [lng, lat] = (feature.geometry as Point).coordinates
    popup.setLngLat([lng, lat]).setDOMContent(el).addTo(map)
  })

  map.on('mouseleave', DOT_ID, () => popup.remove())
}
