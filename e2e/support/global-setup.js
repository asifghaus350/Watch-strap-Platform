import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { E2E_ENV, databaseName } from './env.js'

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backend')

/** Seeds the journeys' own database with the demo data (wipes only that database). */
export default async function globalSetup() {
  const name = databaseName(E2E_ENV.MONGODB_URI)
  if (!name.endsWith('_e2e')) {
    throw new Error(`Refusing to seed "${name}": the e2e database name must end in _e2e`)
  }
  fs.mkdirSync(E2E_ENV.UPLOAD_DIR, { recursive: true })
  execFileSync(process.execPath, ['seed/seed.js'], { cwd: backend, env: { ...process.env, ...E2E_ENV }, stdio: 'inherit' })
}
