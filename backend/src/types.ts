// Shared vehicle types.

// Transit mode, bucketed from GTFS route_type (standard + extended ranges).
// 'other' is the catch-all when route_type is missing or unrecognised.
export type VehicleMode =
  | 'bus'
  | 'rail'
  | 'tram'
  | 'metro'
  | 'ferry'
  | 'cablecar'
  | 'other'

// What the feed alone gives us (position + the static join keys).
export type RawVehicle = {
  id: string
  lat: number
  lng: number
  reportedAt: number | null // position timestamp in milliseconds
  serviceDate: string | null // GTFS start_date (YYYYMMDD)
  bearing: number
  speed: number | null // km/h; null when the operator omits it
  tripId: string | null // join key into the static dataset
  routeId: string | null // join key into the static dataset
}

// What a trip's TripUpdate tells us about its live progress.
export type TripProgress = {
  delay: number | null // seconds late (negative = early)
  nextStopSeq: number | null // stop_sequence of the stop the vehicle will serve next
}

// A raw vehicle after the static join adds readable info.
export type Vehicle = RawVehicle & {
  line: string | null
  routeName: string | null
  destination: string | null
  operator: string | null
  mode: VehicleMode // bus/rail/tram/… derived from the route's route_type
  // TripProgress fields, null when the trip has no TripUpdate.
  delay: number | null
  nextStopSeq: number | null
}

// One scheduled stop on a trip, from the static GTFS stops + stop_times join.
export type TripStop = {
  seq: number // stop_sequence — the order along the trip
  name: string // stop_name
  lat: number
  lon: number
  departure: string | null // scheduled departure, "HH:MM:SS" (may exceed 24h)
  headsign: string | null // per-stop headsign, when the feed provides one
}
