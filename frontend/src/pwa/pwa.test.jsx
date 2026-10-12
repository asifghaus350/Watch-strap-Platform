import fs from 'node:fs'
import process from 'node:process'
import path from 'node:path'
import vm from 'node:vm'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import InstallApp from '../components/layout/InstallApp'
import OfflineBanner from '../components/layout/OfflineBanner'
import { renderWithProviders } from '../test/render'
import { registerServiceWorker } from './registerServiceWorker'

vi.mock('../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
}))

const PUBLIC = path.resolve(process.cwd(), 'public')

/** Loads public/sw.js without a browser and returns its routing rule. */
const loadWorker = () => {
  const context = vm.createContext({ URL })
  vm.runInContext(fs.readFileSync(path.join(PUBLIC, 'sw.js'), 'utf8'), context)
  return context.strategyFor
}

/** Width and height from a PNG file's header. */
const pngSize = (file) => {
  const bytes = fs.readFileSync(path.join(PUBLIC, file))
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('service worker', () => {
  const strategyFor = loadWorker()
  const origin = 'https://watchstrap.example'
  const get = (url, mode = 'cors') => strategyFor({ url, method: 'GET', mode, origin })

  it('never caches the API or uploads, and leaves other methods alone', () => {
    expect(get(`${origin}/api/products`)).toBeNull()
    expect(get('https://api.watchstrap.example/api/cart')).toBeNull()
    expect(get(`${origin}/uploads/strap.jpg`)).toBeNull()
    expect(strategyFor({ url: `${origin}/assets/index.js`, method: 'POST', mode: 'cors', origin })).toBeNull()
  })

  it('answers pages from the network (offline page as fallback) and caches built files and fonts', () => {
    expect(get(`${origin}/products/heritage`, 'navigate')).toBe('page')
    expect(get(`${origin}/assets/index-abc123.js`)).toBe('asset')
    expect(get(`${origin}/icons/icon-192.png`)).toBe('asset')
    expect(get('https://fonts.gstatic.com/s/inter.woff2')).toBe('font')
    expect(get('https://cdn.other.example/script.js')).toBeNull()
  })
})

describe('web app manifest', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'manifest.webmanifest'), 'utf8'))

  it('describes an installable standalone app with the brand colours', () => {
    expect(manifest).toMatchObject({ name: 'Watch Strap Co.', display: 'standalone', start_url: '/?source=app', theme_color: '#22362c' })
  })

  it('points at icons that exist in the sizes it claims', () => {
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true)
    for (const icon of manifest.icons) {
      const [width, height] = icon.sizes.split('x').map(Number)
      expect(pngSize(icon.src)).toEqual([width, height])
    }
    expect(pngSize('/icons/apple-touch-icon.png')).toEqual([180, 180])
    expect(fs.existsSync(path.join(PUBLIC, 'offline.html'))).toBe(true)
  })
})

describe('registerServiceWorker', () => {
  it('does nothing in development', () => {
    expect(registerServiceWorker({ enabled: false })).toBe(false)
  })

  it('registers /sw.js once the page has loaded', async () => {
    const register = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true })

    expect(registerServiceWorker({ enabled: true })).toBe(true)
    window.dispatchEvent(new Event('load'))
    expect(register).toHaveBeenCalledWith('/sw.js')
    delete navigator.serviceWorker
  })
})

describe('install and offline', () => {
  it('offers to install when the browser allows it, then opens its dialog', async () => {
    const user = userEvent.setup()
    renderWithProviders(<InstallApp />)
    expect(screen.queryByRole('button', { name: 'Install the app' })).not.toBeInTheDocument()

    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.prompt = vi.fn()
    event.userChoice = Promise.resolve({ outcome: 'accepted' })
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)

    await user.click(await screen.findByRole('button', { name: 'Install the app' }))
    expect(event.prompt).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Install the app' })).not.toBeInTheDocument()
  })

  it('tells iPhone users how to add it to the home screen', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    renderWithProviders(<InstallApp />)
    expect(screen.getByText('Get the app: tap Share, then “Add to Home Screen”.')).toBeInTheDocument()
  })

  it('shows a strip while the device is offline', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    renderWithProviders(<OfflineBanner />)
    expect(screen.queryByText(/You are offline/)).not.toBeInTheDocument()

    online.mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByText('You are offline. Prices and stock will update when you are back online.')).toBeInTheDocument()

    online.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.queryByText(/You are offline/)).not.toBeInTheDocument()
  })
})
