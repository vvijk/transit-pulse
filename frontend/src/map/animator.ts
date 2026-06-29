// Smoothly interpolates vehicle positions between server snapshots.
// Pure logic: feed it new targets, ask it for the current frame's positions.

import type { Vehicle } from '../types'

const DURATION = 3000 // ms to glide from old to new position (≈ backend poll rate)

type Track = {
  vehicle: Vehicle // latest full data (line, speed, …)
  fromLng: number
  fromLat: number
  toLng: number
  toLat: number
  startTime: number // when this glide began
}

let tracks = new Map<string, Track>()

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Where a track should be drawn right now (clamped at the target). */
function positionAt(track: Track, now: number): { lng: number; lat: number } {
  const t = Math.min((now - track.startTime) / DURATION, 1)
  return {
    lng: lerp(track.fromLng, track.toLng, t),
    lat: lerp(track.fromLat, track.toLat, t),
  }
}

/**
 * A new snapshot arrived: aim each vehicle at its new spot, starting the glide
 * from wherever it's *currently shown* (so motion stays continuous).
 */
export function setTargets(vehicles: Vehicle[], now = performance.now()): void {
  const next = new Map<string, Track>()
  for (const v of vehicles) {
    const prev = tracks.get(v.id)
    const start = prev ? positionAt(prev, now) : { lng: v.lng, lat: v.lat }
    next.set(v.id, {
      vehicle: v,
      fromLng: start.lng,
      fromLat: start.lat,
      toLng: v.lng,
      toLat: v.lat,
      startTime: now,
    })
  }
  tracks = next // vehicles that vanished from the snapshot are dropped
}

/** The interpolated vehicle list to render for this animation frame. */
export function frame(now = performance.now()): Vehicle[] {
  const out: Vehicle[] = []
  for (const track of tracks.values()) {
    const pos = positionAt(track, now)
    out.push({ ...track.vehicle, lng: pos.lng, lat: pos.lat })
  }
  return out
}
