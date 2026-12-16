import type { TripStop } from './types'

const stockholm = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Stockholm',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
})

function seconds(departure: string | null) {
  if (!departure) return NaN
  const [h, m, s] = departure.split(':').map(Number)
  return h * 3600 + m * 60 + (s || 0)
}

// GTFS counts from the start of the service day. For example, 00:30 on
// Tuesday is 24:30 on a trip that started on Monday.
export function scheduledStopIndex(
  stops: Pick<TripStop, 'departure'>[],
  serviceDate: string | null,
  now: number,
) {
  const parts = stockholm.formatToParts(now)
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value)
  let elapsed = get('hour') * 3600 + get('minute') * 60 + get('second')
  if (serviceDate && /^\d{8}$/.test(serviceDate)) {
    const today = Date.UTC(get('year'), get('month') - 1, get('day'))
    const start = Date.UTC(
      Number(serviceDate.slice(0, 4)),
      Number(serviceDate.slice(4, 6)) - 1,
      Number(serviceDate.slice(6)),
    )
    elapsed += (today - start) / 1000
  } else {
    // Without a date, infer yesterday only during the trip's overnight window.
    const last = stops.slice().reverse().find(s => s.departure)?.departure
    if (last && elapsed + 86400 <= seconds(last)) elapsed += 86400
  }
  return stops.findIndex(s => seconds(s.departure) >= elapsed)
}
