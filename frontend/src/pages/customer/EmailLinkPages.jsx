import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'

import { authApi } from '../../api/endpoints'
import FormField from '../../components/common/FormField'
import { Button } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function Card({ title, subtitle, children, footer }) {
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-md">
        <h1 className="text-3xl">{title}</h1>
        {subtitle ? <p className="mt-2 text-sm text-muted">{subtitle}</p> : null}
        <div className="mt-8 rounded-card border border-line bg-surface p-6 sm:p-8">{children}</div>
        {footer ? <p className="mt-6 text-center text-sm text-ink-soft">{footer}</p> : null}
      </div>
    </div>
  )
}

function Alert({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
      {message}
    </p>
  )
}

/** In development the API returns the emailed link, since no email is sent. */
export function DevLink({ url }) {
  if (!url) return null
  const path = new URL(url).pathname + new URL(url).search
  return (
    <p className="rounded-lg bg-sand px-4 py-3 text-xs text-ink-soft">
      Test mode, no email is sent.{' '}
      <Link to={path} className="font-medium text-ink underline underline-offset-2">
        Open the emailed link
      </Link>
    </p>
  )
}

const backToSignIn = (
  <Link to="/login" className="font-medium text-ink underline underline-offset-2">
    Back to sign in
  </Link>
)

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot password')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(null)

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    if (!EMAIL.test(email.trim())) {
      setError('Enter a valid email address')
      return
    }
    setBusy(true)
    try {
      const response = await authApi.forgotPassword(email.trim())
      setSent({ message: response.message, devUrl: response.data?.devUrl })
    } catch (err) {
      if (err.fieldErrors?.email) setError(err.fieldErrors.email)
      else setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card
      title="Forgot your password?"
      subtitle="Enter the email you sign in with and we will send you a link to choose a new password."
      footer={backToSignIn}
    >
      {sent ? (
        <div role="status" className="space-y-4">
          <p className="text-sm">{sent.message}</p>
          <p className="text-sm text-muted">The link works for 30 minutes. Check your spam folder if it does not arrive.</p>
          <DevLink url={sent.devUrl} />
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <Alert message={formError} />
          <FormField
            id="forgot-email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            error={error}
            onChange={(event) => {
              setEmail(event.target.value)
              if (error) setError('')
            }}
          />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Send reset link
          </Button>
          <p className="text-xs text-muted">Signed up with your mobile number? Sign in with a one-time code instead.</p>
        </form>
      )}
    </Card>
  )
}

export function ResetPasswordPage() {
  useDocumentTitle('Choose a new password')
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const navigate = useNavigate()
  const { startSession } = useAuth()
  const [values, setValues] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!token) {
    return (
      <Card title="Choose a new password" footer={backToSignIn}>
        <p className="text-sm text-ink-soft">
          This link is missing its code. Use the link from the email, or{' '}
          <Link to="/forgot-password" className="font-medium text-ink underline underline-offset-2">
            ask for a new one
          </Link>
          .
        </p>
      </Card>
    )
  }

  const field = (name) => ({
    value: values[name],
    error: errors[name],
    onChange: (event) => {
      setValues({ ...values, [name]: event.target.value })
      if (errors[name]) setErrors({ ...errors, [name]: undefined })
    },
  })

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = {}
    if (values.password.length < 8) found.password = 'Use at least 8 characters'
    if (values.confirm !== values.password) found.confirm = 'The passwords do not match'
    setErrors(found)
    if (Object.keys(found).length) return

    setBusy(true)
    try {
      const { data } = await authApi.resetPassword(token, values.password)
      startSession(data)
      navigate(data.user.role === 'admin' ? '/admin' : '/account', { replace: true, state: { passwordReset: true } })
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card
      title="Choose a new password"
      subtitle="You will be signed in, and signed out on every other device."
      footer={backToSignIn}
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError ? (
          <div role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
            {formError}{' '}
            <Link to="/forgot-password" className="font-medium underline underline-offset-2">
              Ask for a new link
            </Link>
          </div>
        ) : null}
        <FormField
          id="reset-password"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          {...field('password')}
        />
        <FormField
          id="reset-confirm"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          {...field('confirm')}
        />
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Save password
        </Button>
      </form>
    </Card>
  )
}

/**
 * The verification link. It asks for a click first, so a mail app that
 * opens links to preview them cannot use the link up.
 */
export function VerifyEmailPage() {
  useDocumentTitle('Confirm your email')
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const { user, setUser } = useAuth()
  const [state, setState] = useState({ status: 'idle', message: '' })

  if (!token) return <Navigate to="/account" replace />

  const verify = async () => {
    setState({ status: 'sending', message: '' })
    try {
      const response = await authApi.verifyEmail(token)
      if (user && user._id === response.data.user._id) setUser(response.data.user)
      setState({ status: 'done', message: response.message })
    } catch (err) {
      setState({ status: 'error', message: err.message })
    }
  }

  return (
    <Card title="Confirm your email">
      {state.status === 'done' ? (
        <div role="status" className="space-y-4">
          <p className="font-medium">{state.message}</p>
          <Button to={user ? '/account' : '/login'} variant="outline">
            {user ? 'Go to my account' : 'Sign in'}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-ink-soft">Confirm that this email address is yours.</p>
          <Alert message={state.status === 'error' ? state.message : ''} />
          <Button size="lg" className="w-full" loading={state.status === 'sending'} onClick={verify}>
            Confirm my email
          </Button>
        </div>
      )}
    </Card>
  )
}

/** Shown in My account until the email is confirmed. */
export function VerifyEmailBanner() {
  const { user } = useAuth()
  const [state, setState] = useState({ status: 'idle', message: '', devUrl: '' })
  if (!user?.email || user.emailVerifiedAt) return null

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
