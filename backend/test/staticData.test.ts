import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'
import StreamZip from 'node-stream-zip'
import { loadStaticData, lookup } from '../src/static/staticData.ts'

test('vehicles with only a trip ID get the route ID used for the map count', async t => {
  const files: Record<string, string> = {
    'agency.txt': 'agency_id,agency_name\na,Transit\n',
    'routes.txt': 'route_id,agency_id,route_short_name,route_type\nr2,a,2,3\n',
    'trips.txt': 'trip_id,route_id,trip_headsign\nt1,r2,Ilanda\n',
  }
  t.mock.method(StreamZip, 'async', function () {
    return {
      stream: (name: string) => Readable.from([files[name]]),
      close() {},
    }
  })
  await loadStaticData()

  const vehicle = lookup('t1', null)
  assert.equal(vehicle.routeId, 'r2')
  assert.equal(vehicle.line, '2')
  assert.equal(lookup('unknown', 'feed-route').routeId, 'feed-route')
  assert.equal(lookup(null, null).routeId, null)
})
