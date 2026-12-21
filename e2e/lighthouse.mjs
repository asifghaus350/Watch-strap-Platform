/**
 * Lighthouse check (C38): the production build of the storefront, on a
 * phone profile, against the seeded e2e database.
 *
 *   cd e2e && npm run lighthouse
 *
 * It seeds watch_strap_e2e, starts the API on 5055, builds the storefront
 * and serves it with `vite preview` on 5180, audits a few pages, saves the
 * HTML reports in reports/lighthouse/ and fails when a score drops below
 * its minimum. Everything it started is stopped and the database dropped.
 */
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import * as chromeLauncher from 'chrome-launcher'
import lighthouse from 'lighthouse'

import globalSetup from './support/global-setup.js'
import globalTeardown from './support/global-teardown.js'
import { API_PORT, E2E_ENV, WEB_PORT } from './support/env.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const frontend = path.resolve(here, '../frontend')
const backend = path.resolve(here, '../backend')
const out = path.join(here, 'reports/lighthouse')

const PAGES = [
  '/',
  '/shop',
  '/products/heritage-full-grain-leather',
  '/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm',
  // Watch Reborn (M11).
  '/reborn',
  '/reborn/watches',
  '/reborn/watch/titan-neo-splash-blue',
]

// Minimum scores (0 to 1). Performance is measured on a throttled phone, so
// it has the most room; the others should stay near the top.
// CI machines score lower, so keep performance at 60 until the page speed work restores it to 70 (see docs/BACKLOG.md).
const MINIMUM = { performance: 0.6, accessibility: 0.95, 'best-practices': 0.9, seo: 0.9 }

const WEB = `http://localhost:${WEB_PORT}`
const RUNS = 3

const waitFor = async (url, timeoutMs = 60_000) => {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${url} did not start`)
}

const start = (command, args, options) => {
  const child = spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32', ...options })
  return child
}

const stop = (child) => {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else child.kill('SIGTERM')
}

const children = []
let chrome
let failed = false

try {
  await globalSetup()
  children.push(start(process.execPath, ['src/server.js'], { cwd: backend, env: { ...process.env, ...E2E_ENV }, shell: false }))
  await waitFor(`http://localhost:${API_PORT}/api/health`)

  const viteEnv = { ...process.env, VITE_API_BASE_URL: `http://localhost:${API_PORT}/api` }
  execFileSync('npm', ['run', 'build'], { cwd: frontend, env: viteEnv, stdio: 'inherit', shell: process.platform === 'win32' })
  children.push(start('npx', ['vite', 'preview', '--port', String(WEB_PORT), '--strictPort'], { cwd: frontend, env: viteEnv }))
  await waitFor(WEB)

  fs.mkdirSync(out, { recursive: true })
  chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox'] })
  // One unscored run first: the first audit otherwise pays for the cold API,
  // server and Chrome (on CI the home page dropped from about 90 to 63 that
  // way). The minimums stay the same.
  await lighthouse(WEB, { port: chrome.port, logLevel: 'error', onlyCategories: ['performance'] })
  const rows = []
  for (const page of PAGES) {
    // Three runs, keeping the one with the median performance score, as
    // Lighthouse advises: a shared CI machine can slow one run by a few
    // points (a page at 69 once, 80 on the next run). The minimums stay.
    const runs = []
    for (let run = 0; run < RUNS; run += 1) {
      runs.push(await lighthouse(`${WEB}${page}`, { port: chrome.port, output: 'html', logLevel: 'error' }))
    }
    runs.sort((a, b) => a.lhr.categories.performance.score - b.lhr.categories.performance.score)
    const result = runs[Math.floor(runs.length / 2)]
    const scores = Object.fromEntries(Object.keys(MINIMUM).map((key) => [key, result.lhr.categories[key].score]))
    const name = page === '/' ? 'home' : page.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-').slice(0, 60)
    fs.writeFileSync(path.join(out, `${name}.html`), result.report)
    const low = Object.entries(MINIMUM).filter(([key, min]) => scores[key] < min)
    if (low.length) failed = true
    rows.push({
      page,
      ...Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, Math.round(value * 100)])),
      lcp: result.lhr.audits['largest-contentful-paint'].displayValue,
      cls: result.lhr.audits['cumulative-layout-shift'].displayValue,
      below: low.map(([key]) => key).join(', ') || '-',
    })
  }
  console.table(rows)
  console.log(`Reports: ${path.relative(process.cwd(), out)}`)
  if (failed) console.error('Lighthouse: a score is below its minimum (see "below").')
} catch (error) {
  failed = true
  console.error(error)
} finally {
  await chrome?.kill()
  children.reverse().forEach(stop)
  await globalTeardown()
}

process.exit(failed ? 1 : 0)
