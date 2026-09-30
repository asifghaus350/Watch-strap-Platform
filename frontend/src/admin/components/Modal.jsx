import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import Icon from '../../components/common/Icon'
import { Button } from '../../components/common/ui'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * An accessible dialog: focus moves into it and stays there, Escape or a
 * click on the backdrop closes it, and focus returns to what opened it.
 */
export function Modal({ open, title, onClose, children, footer, size = 'md' }) {
  const panel = useRef(null)
  const titleId = useId()

  // The latest onClose, so the focus setup below runs only when the dialog
  // opens (not on every render, which would steal focus from inputs).
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined

    const opener = document.activeElement
    const node = panel.current
    const first = node.querySelector('[data-autofocus]') || node.querySelector(FOCUSABLE) || node
    first.focus()

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        closeRef.current()
        return
      }

      if (event.key !== 'Tab') return
      const items = [...node.querySelectorAll(FOCUSABLE)]
      if (items.length === 0) return
      const [head, tail] = [items[0], items.at(-1)]
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault()
        tail.focus()
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault()
        head.focus()
      }
    }

    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    node.addEventListener('keydown', onKeyDown)

    return () => {
      node.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = overflow
      opener?.focus?.()
    }
  }, [open])

  if (!open) return null

  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' }

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink/50" aria-hidden="true" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative flex max-h-[92vh] w-full ${widths[size]} flex-col rounded-t-card bg-surface shadow-2xl sm:rounded-card`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <h2 id={titleId} className="font-sans text-lg font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 rounded-full p-1.5 text-muted hover:bg-sand hover:text-ink">
            <Icon name="close" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4 sm:px-6">{footer}</div> : null}
      </div>
    </div>,
    document.body
  )
}

/**
 * Asks before a destructive or hard-to-undo action. `onConfirm` may be
 * async: the button shows a spinner and a failure is shown in the dialog.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onClose,
  children,
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const close = () => {
    if (busy) return
    setError('')
    onClose()
  }

  const confirm = async () => {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      setBusy(false)
      onClose()
    } catch (confirmError) {
      setError(confirmError.message)
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={title}
      onClose={close}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'accent' : 'primary'}
            className={tone === 'danger' ? 'bg-sale hover:bg-sale/90' : ''}
            loading={busy}
            onClick={confirm}
            data-autofocus
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message ? <p className="text-sm text-ink-soft">{message}</p> : null}
      {children}
      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {error}
        </p>
      ) : null}
    </Modal>
  )
}
