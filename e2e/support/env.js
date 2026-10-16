import os from 'node:os'
import path from 'node:path'

/** Ports and settings of the servers the journeys start (never 5000 or 5173). */
export const API_PORT = 5055
export const WEB_PORT = 5180

// The journeys' own database. global-setup refuses any name that does not
// end in _e2e, so a typo can never wipe a real database.
export const MONGODB_URI = process.env.E2E_MONGODB_URI || 'mongodb://localhost:27017/watch_strap_e2e'

export const databaseName = (uri = MONGODB_URI) => new URL(uri).pathname.replace(/^\//, '').split('?')[0]

export const E2E_ENV = {
  NODE_ENV: 'development',
  PORT: String(API_PORT),
  MONGODB_URI,
  JWT_SECRET: 'e2e-only-secret-not-for-real-use',
  CLIENT_URL: `http://localhost:${WEB_PORT}`,
  APP_URL: `http://localhost:${WEB_PORT}`,
  UPLOAD_DIR: path.join(os.tmpdir(), 'watch-strap-e2e-uploads'),
  SHIPROCKET_WEBHOOK_TOKEN: 'e2e-courier-hook',
}
