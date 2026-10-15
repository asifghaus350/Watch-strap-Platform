import { createRequire } from 'node:module'
import fs from 'node:fs'

import { E2E_ENV, databaseName } from './env.js'

// The backend's mongoose, so the e2e package needs no database driver of its own.
const require = createRequire(new URL('../../backend/package.json', import.meta.url))
const mongoose = require('mongoose')

/** Drops the journeys' database and their uploads once every test has run. */
export default async function globalTeardown() {
  if (process.env.E2E_KEEP_DATA) return
  const name = databaseName(E2E_ENV.MONGODB_URI)
  if (!name.endsWith('_e2e')) return
  const connection = await mongoose.createConnection(E2E_ENV.MONGODB_URI).asPromise()
  await connection.dropDatabase()
  await connection.close()
  fs.rmSync(E2E_ENV.UPLOAD_DIR, { recursive: true, force: true })
}
