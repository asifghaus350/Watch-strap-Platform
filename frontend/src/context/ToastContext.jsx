import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import Icon from '../components/common/Icon'

const ToastContext = createContext(null)

const DURATION_MS = 4000

/**
 * Short confirmation messages ("Added to cart"). Announced to screen
 * readers through a polite live region.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(1)

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), [])

  const show = useCallback(
    (message, { tone = 'success', action } = {}) => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-1), { id, message, tone, action }])
      setTimeout(() => dismiss(id), DURATION_MS)
    },
    [dismiss]
  )

  const value = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-card px-4 py-3 text-sm shadow-xl shadow-ink/20 ring-1 ring-white/25 ${
              toast.tone === 'error' ? 'bg-sale text-white' : 'bg-ink text-paper'
            }`}
          >
            <Icon name={toast.tone === 'error' ? 'close' : 'check'} className="size-4 shrink-0" />
            <span className="flex-1">{toast.message}</span>
            {toast.action ? (
              <Link to={toast.action.to} onClick={() => dismiss(toast.id)} className="font-medium underline underline-offset-2">
                {toast.action.label}
              </Link>
            ) : null}
            <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
              <Icon name="close" className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside <ToastProvider>')
  return context
}
