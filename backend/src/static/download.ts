// Downloads the national GTFS static zip to disk (once) and lists what's inside.
// Run with: npm run static:download

import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import StreamZip from 'node-stream-zip'

// In containers the key comes from the real environment, so a missing .env is fine.
try {
  process.loadEnvFile()
} catch {
  // no .env on disk — rely on process.env
}

const KEY = process.env.TRAFIKLAB_STATIC_KEY
if (!KEY || KEY === 'your-static-key-here') {
  throw new Error('TRAFIKLAB_STATIC_KEY missing — add it to backend/.env')
}

const URL = `https://opendata.samtrafiken.se/gtfs-sweden/sweden.zip?key=${KEY}`
const DATA_DIR = 'data'
const ZIP_PATH = `${DATA_DIR}/sweden.zip`

// 1. Download to disk — but only if we don't already have it (it's big).
if (existsSync(ZIP_PATH)) {
  console.log(`${ZIP_PATH} already exists — skipping download.`)
} else {
  mkdirSync(DATA_DIR, { recursive: true })
  console.log('Downloading sweden.zip (this can take a while)…')

  const res = await fetch(URL)
  if (!res.ok || !res.body) {
    throw new Error(`Download failed: ${res.status} ${res.statusText}`)
  }
  // Stream the response straight to a file — never holds the whole zip in memory.
  // Cast bridges a known @types/node gap between the fetch body's ReadableStream
  // and the one Readable.fromWeb expects; they're the same stream at runtime.
  const body = res.body as import('node:stream/web').ReadableStream<Uint8Array>
  await pipeline(Readable.fromWeb(body), createWriteStream(ZIP_PATH))
  console.log('Download complete.')
}

// 2. Peek inside: list every file and its uncompressed size.
const zip = new StreamZip.async({ file: ZIP_PATH })
const entries = await zip.entries()

console.log('\nFiles in the archive:')
for (const entry of Object.values(entries)) {
  const mb = (entry.size / 1_000_000).toFixed(1)
  console.log(`  ${entry.name.padEnd(22)} ${mb} MB`)
}
await zip.close()
