import type { Map as MapLibreMap } from 'maplibre-gl'

/** Retain OpenFreeMap's geography and label hierarchy in a quieter atlas palette. */
export function applyAtlasStyle(map: MapLibreMap): void {
  for (const layer of map.getStyle().layers) {
    const source = 'source-layer' in layer ? layer['source-layer'] : undefined
    if (layer.type === 'background') {
      map.setPaintProperty(layer.id, 'background-color', '#f4f3eb')
    } else if (layer.type === 'raster') {
      map.setPaintProperty(layer.id, 'raster-saturation', -1)
      map.setPaintProperty(layer.id, 'raster-opacity', 0.08)
    } else if (layer.type === 'fill') {
      const color =
        source === 'water'
          ? '#d7e1d9'
          : source === 'landcover' || source === 'park'
            ? '#dce4d2'
            : source === 'building'
              ? '#dedfd4'
              : '#e9eadf'
      map.setPaintProperty(layer.id, 'fill-color', color)
      if (layer.paint?.['fill-outline-color']) {
        map.setPaintProperty(layer.id, 'fill-outline-color', '#d4dbcc')
      }
    } else if (layer.type === 'line') {
      const color =
        source === 'waterway'
          ? '#c5d4ca'
          : source === 'boundary'
            ? '#a4af9e'
            : layer.id.includes('casing') || layer.id.includes('rail')
              ? '#d0d5c6'
              : '#ffffff'
      map.setPaintProperty(layer.id, 'line-color', color)
    } else if (layer.type === 'symbol') {
      // Static stop icons resemble live vehicles; the selected journey supplies
      // its own stops, so leave the basemap's POIs out of this transport view.
      if (source === 'poi' || source === 'aerodrome_label') {
        map.setLayoutProperty(layer.id, 'visibility', 'none')
      } else if (layer.layout?.['text-field']) {
        map.setPaintProperty(layer.id, 'text-color', '#718071')
        map.setPaintProperty(layer.id, 'text-halo-color', '#f7f5ef')
      }
    }
  }
}
