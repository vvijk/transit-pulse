// Lucide icons (v1.22.0, ISC licensed — https://lucide.dev) for each transit
// mode. The inner SVG markup is the source of truth shared by the map layer
// (rasterised to a bitmap) and the Legend (rendered inline). One mode → one glyph.

import type { VehicleMode } from '../types'

// Inner markup of each Lucide icon, copied verbatim from the published SVGs.
// Stroke colour is applied by the wrapper in modeSvg(), not baked in here.
const GLYPHS: Record<Exclude<VehicleMode, 'other'>, string> = {
  // lucide: bus
  bus: `
    <path d="M8 6v6" /><path d="M15 6v6" /><path d="M2 12h19.6" />
    <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
    <circle cx="7" cy="18" r="2" /><path d="M9 18h5" /><circle cx="16" cy="18" r="2" />`,
  // lucide: train-front
  rail: `
    <path d="M8 3.1V7a4 4 0 0 0 8 0V3.1" /><path d="m9 15-1-1" /><path d="m15 15 1-1" />
    <path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z" />
    <path d="m8 19-2 3" /><path d="m16 19 2 3" />`,
  // lucide: tram-front
  tram: `
    <rect width="16" height="16" x="4" y="3" rx="2" /><path d="M4 11h16" /><path d="M12 3v8" />
    <path d="m8 19-2 3" /><path d="m18 22-2-3" /><path d="M8 15h.01" /><path d="M16 15h.01" />`,
  // lucide: train-front-tunnel
  metro: `
    <path d="M2 22V12a10 10 0 1 1 20 0v10" /><path d="M15 6.8v1.4a3 2.8 0 1 1-6 0V6.8" />
    <path d="M10 15h.01" /><path d="M14 15h.01" />
    <path d="M10 19a4 4 0 0 1-4-4v-3a6 6 0 1 1 12 0v3a4 4 0 0 1-4 4Z" />
    <path d="m9 19-2 3" /><path d="m15 19 2 3" />`,
  // lucide: ship
  ferry: `
    <path d="M12 10.189V14" /><path d="M12 2v3" />
    <path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6" />
    <path d="M19.38 20A11.6 11.6 0 0 0 21 14l-8.188-3.639a2 2 0 0 0-1.624 0L3 14a11.6 11.6 0 0 0 2.81 7.76" />
    <path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />`,
  // lucide: cable-car
  cablecar: `
    <path d="M10 3h.01" /><path d="M14 2h.01" /><path d="m2 9 20-5" /><path d="M12 12V6.5" />
    <rect width="16" height="10" x="4" y="12" rx="3" /><path d="M9 12v5" /><path d="M15 12v5" /><path d="M4 17h16" />`,
}

// Human-readable name per mode (vehicle card, legend).
export const MODE_LABELS: Record<VehicleMode, string> = {
  bus: 'Bus',
  rail: 'Train',
  tram: 'Tram',
  metro: 'Metro',
  ferry: 'Ferry',
  cablecar: 'Cable car',
  other: 'Other',
}

// Every mode the map can draw an icon for (used to pre-rasterise images).
export const MODES: VehicleMode[] = [
  'bus',
  'rail',
  'tram',
  'metro',
  'ferry',
  'cablecar',
  'other',
]

/**
 * A complete SVG string for a mode, stroked in `color`. Unknown/'other' modes
 * fall back to a simple filled dot so there's always something to draw.
 */
export function modeSvg(mode: VehicleMode, color = 'currentColor'): string {
  const inner =
    GLYPHS[mode as Exclude<VehicleMode, 'other'>] ??
    `<circle cx="12" cy="12" r="3.5" fill="${color}" stroke="none" />`
  // Explicit width/height (not just viewBox) so the SVG has an intrinsic size —
  // required for rasterising via an <img> element.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" ` +
    `fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    `${inner}</svg>`
  )
}
