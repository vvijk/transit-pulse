import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { buildStopsDb } from './buildStopsDb.ts'
import { download } from './download.ts'
import { pointer, scheduleDir } from './paths.ts'
import { loadStaticData } from './staticData.ts'

if (existsSync('.env')) process.loadEnvFile()
const refresh = process.argv.includes('--refresh')
if (refresh || !existsSync(scheduleDir + '/sweden.zip')) {
  const key = process.env.TRAFIKLAB_STATIC_KEY
  if (!key || key.startsWith('your-')) throw new Error('Set TRAFIKLAB_STATIC_KEY')
  await mkdir('data', { recursive: true })
  const dir = refresh ? await mkdtemp('data/schedule-') : scheduleDir
  try {
    console.log(`Downloading timetable into ${dir}`)
    await download(dir + '/sweden.zip', key)
    if (refresh) {
      await loadStaticData(dir)
      await buildStopsDb(dir)
      const temp = dir + '/current.txt'
      await writeFile(temp, basename(dir) + '\n')
      await rename(temp, pointer)
      console.log(`Restart to use ${dir}. Previous timetable in ${scheduleDir}.`)
    }
  } catch (error) {
    if (refresh) await rm(dir, { recursive: true, force: true })
    throw error
  }
}
