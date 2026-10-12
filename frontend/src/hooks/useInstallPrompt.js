import { useEffect, useState } from 'react'

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)

const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)

/**
 * Installing the store as an app.
 * - Chrome, Edge and Android fire "beforeinstallprompt": we keep it and show
 *   our own button, which opens the browser's install dialog.
 * - Safari on iPhone has no prompt: `iosHint` says to use Share → Add to Home Screen.
 * - Nothing is offered once the app is installed or opened as the app.
 */
export function useInstallPrompt() {
  const [prompt, setPrompt] = useState(null)
  const [installed, setInstalled] = useState(isStandalone)

  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault()
      setPrompt(event)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = async () => {
    if (!prompt) return false
    prompt.prompt()
    const { outcome } = await prompt.userChoice
    // A prompt can be used once; the browser fires a new one if it is allowed again.
    setPrompt(null)
    if (outcome === 'accepted') setInstalled(true)
    return outcome === 'accepted'
  }

  return {
    canInstall: !installed && Boolean(prompt),
    iosHint: !installed && !prompt && isIos(),
    install,
  }
}
