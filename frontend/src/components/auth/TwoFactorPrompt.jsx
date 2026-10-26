import { useState } from 'react'

import FormField from '../common/FormField'
import { Modal } from '../common/Modal'
import { Button } from '../common/ui'

/**
 * The second step of a staff sign-in (two-step sign-in): the 6-digit code
 * from the authenticator app, or one of the recovery codes. Opened by
 * AuthContext whenever a sign-in answers { twoFactorRequired }.
 */
export default function TwoFactorPrompt({ open, onSubmit, onCancel }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    const clean = code.trim()
    if (clean.length < 6) return setError('Enter the 6-digit code, or a recovery code')
    setBusy(true)
    setError('')
    try {
      await onSubmit(clean)
      setCode('')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} title="Two-step sign-in" onClose={onCancel} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-ink-soft">Open your authenticator app and enter the 6-digit code for Watch Strap Co. Lost your phone? Use one of your recovery codes.</p>
        {error ? (
          <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2 text-sm text-sale">
            {error}
          </p>
        ) : null}
        <FormField
          id="two-factor-code"
          label="Code"
          inputMode="text"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="123456"
        />
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" loading={busy}>
            Verify and sign in
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}
