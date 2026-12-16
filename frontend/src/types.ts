// The shape of a vehicle as the frontend understands it.
// Mirrors the backend's Vehicle type — same fields cross the wire later.

// Transit mode, mirrors the backend's VehicleMode (derived from route_type).
export type VehicleMode =
  | 'bus'
  | 'rail'
  | 'tram'
  | 'metro'
  | 'ferry'
  | 'cablecar'
  | 'other'

export type Vehicle = {
  id: string
  lat: number
  lng: number
  reportedAt: number | null // position timestamp in milliseconds
  serviceDate: string | null // GTFS start_date (YYYYMMDD)
  bearing: number
  speed: number | null // km/h
  tripId: string | null // static-data join key, shown in the vehicle card
  routeId: string | null // static-data join key, shown in the vehicle card
  line: string | null // route number, e.g. "3"
  routeName: string | null // route long name (often null in SE feeds)
  destination: string | null // headsign (often null in SE feeds)
  operator: string | null // agency name
  mode: VehicleMode // bus/rail/tram/… — drives which icon is drawn
  delay: number | null // seconds late (negative = early); null = no delay data
  nextStopSeq: number | null // stop_sequence the vehicle will serve next; null = no data
}

// One scheduled stop on a trip — mirrors the backend's TripStop.
export type TripStop = {
  seq: number // stop_sequence — order along the trip
  name: string
  lat: number
  lon: number
  departure: string | null // "HH:MM:SS" (may exceed 24h)
  headsign: string | null
}
