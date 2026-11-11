import { useState } from 'react'

import { authApi } from '../../api/endpoints'
import DevLink from '../auth/DevLink'
import { Button } from '../common/ui'
import { useAuth } from '../../context/AuthContext'
import { useSettings } from '../../hooks/useSettings'

/** Shown in My account until the email is confirmed, while Store settings' confirmEmails is on. */
export default function VerifyEmailBanner() {
  const { user } = useAuth()
  const { confirmEmails } = useSettings()
  const [state, setState] = useState({ status: 'idle', message: '', devUrl: '' })
  if (!confirmEmails || !user?.email || user.emailVerifiedAt) return null

  const resend = async () => {
    setState({ status: 'sending', message: '', devUrl: '' })
    try {
      const response = await authApi.resendVerification()
      setState({ status: 'done', message: response.message, devUrl: response.data?.devUrl ?? '' })
    } catch (err) {
      setState({ status: 'error', message: err.message, devUrl: '' })
    }
  }

  return (
    <div className="mt-6 rounded-card border border-cognac/30 bg-cognac-soft px-5 py-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 [overflow-wrap:anywhere]">
          Please confirm <span className="font-medium">{user.email}</span>. We sent you a link when you added it.
        </p>
        <Button size="sm" variant="outline" loading={state.status === 'sending'} onClick={resend}>
          Send the link again
        </Button>
      </div>
      {state.message ? (
        <p
          role={state.status === 'error' ? 'alert' : 'status'}
          className={`mt-2 ${state.status === 'error' ? 'text-sale' : 'text-ink-soft'}`}
        >
          {state.message}
        </p>
      ) : null}
      {state.devUrl ? (
        <div className="mt-2">
          <DevLink url={state.devUrl} />
        </div>
      ) : null}
    </div>
  )
}
