import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { authApi } from '../../api/endpoints'
import { useAuth } from '../../context/AuthContext'

const SCRIPT_URL = 'https://accounts.google.com/gsi/client'

let scriptPromise = null
let initializedFor = null
// The button on screen right now; Google calls back into it.
let currentHandler = null

/** Loads Google's sign-in script once per page. */
const loadScript = () => {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SCRIPT_URL
      script.async = true
      script.defer = true
      script.onload = resolve
      script.onerror = () => {
        scriptPromise = null
        reject(new Error('Google sign-in could not load. Check your connection.'))
      }
      document.head.appendChild(script)
    })
  }
  return scriptPromise
}

/**
 * Google's "Continue with Google" button. Hidden unless the store has set
 * GOOGLE_CLIENT_ID. Calls onSignedIn(user, created) once signed in.
 */
export default function GoogleSignIn({ onSignedIn, text = 'continue_with' }) {
  const { signInWithGoogle } = useAuth()
  const box = useRef(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const config = useQuery({
    queryKey: ['googleConfig'],
    queryFn: () => authApi.googleConfig().then((envelope) => envelope.data),
    staleTime: Infinity,
    retry: false,
  })
  const clientId = config.data?.enabled ? config.data.clientId : null

  // The latest handler, so Google always calls this button's current props.
  const signedIn = useRef(onSignedIn)
  useEffect(() => {
    signedIn.current = onSignedIn
  }, [onSignedIn])

  useEffect(() => {
    if (!clientId) return undefined
    let cancelled = false

    const handle = async ({ credential }) => {
      setBusy(true)
      setError('')
      try {
        const { user, created } = await signInWithGoogle(credential)
        signedIn.current?.(user, created)
      } catch (err) {
        setError(err.message)
      } finally {
        setBusy(false)
      }
    }
    currentHandler = handle

    loadScript()
      .then(() => {
        if (cancelled || !box.current) return
        if (initializedFor !== clientId) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: (response) => currentHandler?.(response),
            ux_mode: 'popup',
          })
          initializedFor = clientId
        }
        window.google.accounts.id.renderButton(box.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text,
          width: Math.min(400, Math.max(200, box.current.offsetWidth || 320)),
        })
      })
      .catch((err) => !cancelled && setError(err.message))

    return () => {
      cancelled = true
      if (currentHandler === handle) currentHandler = null
    }
  }, [clientId, signInWithGoogle, text])

  if (!clientId) return null

  return (
    <div>
      <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
      <div
        ref={box}
        className={`flex min-h-11 justify-center ${busy ? 'pointer-events-none opacity-60' : ''}`}
        aria-busy={busy}
      />
      {error ? (
        <p role="alert" className="mt-3 text-center text-sm text-sale">
          {error}
        </p>
      ) : null}
    </div>
  )
}
