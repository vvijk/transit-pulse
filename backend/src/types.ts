// Shared vehicle types.

// What the feed alone gives us (position + the static join keys).
export type RawVehicle = {
  id: string
  lat: number
  lng: number
  bearing: number
  speed: number | null // km/h; null when the operator omits it
  tripId: string | null // join key into the static dataset
  routeId: string | null // join key into the static dataset
}

// A raw vehicle after the static join adds readable info.
export type Vehicle = RawVehicle & {
  line: string | null
  routeName: string | null
  destination: string | null
  operator: string | null
}
