// The shape of a vehicle as the frontend understands it.
// Mirrors the backend's Vehicle type — same fields cross the wire later.
export type Vehicle = {
  id: string
  lat: number
  lng: number
  bearing: number
  speed: number | null // km/h
  tripId: string | null // static-data join key, shown in the vehicle card
  routeId: string | null // static-data join key, shown in the vehicle card
  line: string | null // route number, e.g. "3"
  routeName: string | null // route long name (often null in SE feeds)
  destination: string | null // headsign (often null in SE feeds)
  operator: string | null // agency name
}
