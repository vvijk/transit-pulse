import { createWriteStream } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import StreamZip from 'node-stream-zip'

export async function download(path: string, key: string) {
  const temp = path + '.part'
  try {
    const url = new URL('https://opendata.samtrafiken.se/gtfs-sweden/sweden.zip')
    url.searchParams.set('key', key)
    const res = await fetch(url, { signal: AbortSignal.timeout(30 * 60_000) })
    if (!res.ok || !res.body) throw new Error(`Download failed (HTTP ${res.status})`)
    const body = res.body as import('node:stream/web').ReadableStream<Uint8Array>
    await pipeline(Readable.fromWeb(body), createWriteStream(temp))
    const zip = new StreamZip.async({ file: temp })
    try {
      const entries = await zip.entries()
      for (const name of ['agency', 'routes', 'trips', 'stops', 'stop_times']) {
        if (!entries[name + '.txt']?.size) throw new Error(`Missing ${name}.txt`)
      }
    } finally {
      await zip.close()
    }
    await rename(temp, path)
  } finally {
    await rm(temp, { force: true })
  }
}
