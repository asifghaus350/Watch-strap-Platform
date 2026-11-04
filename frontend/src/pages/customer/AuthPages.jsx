import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import GoogleSignIn from '../../components/auth/GoogleSignIn'
import PhoneLogin from '../../components/auth/PhoneLogin'
import FormField from '../../components/common/FormField'
import { Button } from '../../components/common/ui'
import { useSettings } from '../../hooks/useSettings'
import { useAuth } from '../../context/AuthContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { isStaff } from '../../utils/permissions'
import { validateLogin, validateRegister } from '../../utils/validators'

function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-md">
        <h1 className="text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-muted">{subtitle}</p>
        <div className="mt-8 rounded-card border border-line bg-surface p-6 sm:p-8">{children}</div>
        <p className="mt-6 text-center text-sm text-ink-soft">{footer}</p>
      </div>
    </div>
  )
}

/**
 * Shared form logic: client validation first, then the API; field errors
 * from the server are shown under the matching input.
 */
function useAuthForm(initial, validate, submit) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const field = (name) => ({
    value: values[name],
    error: errors[name],
    onChange: (event) => {
      setValues({ ...values, [name]: event.target.value })
      if (errors[name]) setErrors({ ...errors, [name]: undefined })
    },
  })

  const onSubmit = async (event) => {
    event.preventDefault()
    setFormError('')

    const clientErrors = validate(values)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length) return

    setSubmitting(true)
    try {
      await submit(values)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      if (!Object.keys(error.fieldErrors || {}).length) setFormError(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return { field, onSubmit, submitting, formError }
}

/** Where to go after signing in: back to the page that sent them here. */
const useRedirectTarget = () => {
  const location = useLocation()
  return location.state?.from || '/'
}

/** Staff (admin, operations, support) with nowhere particular to go land in the admin panel. */
const homeFor = (user, redirectTo) => (redirectTo === '/' && isStaff(user) ? '/admin' : redirectTo)

export function LoginPage() {
  useDocumentTitle('Sign in')
  const { login, isAuthenticated, user } = useAuth()
  const navigate = useNavigate()
  const redirectTo = useRedirectTarget()
  const [method, setMethod] = useState('email')

  const form = useAuthForm({ email: '', password: '' }, validateLogin, async (values) => {
    const signedIn = await login({ email: values.email.trim(), password: values.password })
    navigate(homeFor(signedIn, redirectTo), { replace: true })
  })
  const { storeName } = useSettings()

  if (isAuthenticated) return <Navigate to={homeFor(user, redirectTo)} replace />

  return (
    <AuthCard
      title="Sign in"
      subtitle={`Welcome back to ${storeName.replace(/\.$/, '')}.`}
      footer={
        <>
          New here?{' '}
          <Link to="/register" state={{ from: redirectTo }} className="font-medium text-ink underline underline-offset-2">
            Create an account
          </Link>
        </>
      }
    >
      <div role="group" aria-label="Sign in with" className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-sand p-1 text-sm">
        {[
          ['email', 'Email'],
          ['phone', 'Mobile number'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={method === value}
            onClick={() => setMethod(value)}
            className={`rounded-full px-3 py-2 font-medium ${method === value ? 'bg-ink text-paper shadow-sm' : 'text-ink-soft hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {method === 'phone' ? (
        <PhoneLogin idPrefix="login-otp" onSignedIn={(signedIn) => navigate(homeFor(signedIn, redirectTo), { replace: true })} />
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="space-y-5">
          {form.formError ? (
            <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
              {form.formError}
            </p>
          ) : null}
          <FormField id="email" label="Email" type="email" autoComplete="email" {...form.field('email')} />
          <div>
            <FormField id="password" label="Password" type="password" autoComplete="current-password" {...form.field('password')} />
            <p className="mt-2 text-right text-sm">
              <Link to="/forgot-password" className="font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline">
                Forgot password?
              </Link>
            </p>
          </div>
          <Button type="submit" size="lg" className="w-full" loading={form.submitting}>
            Sign in
          </Button>
        </form>
      )}
      <GoogleSignIn onSignedIn={(signedIn) => navigate(homeFor(signedIn, redirectTo), { replace: true })} />
    </AuthCard>
  )
}

export function RegisterPage() {
  useDocumentTitle('Create account')
  const { register, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const redirectTo = useRedirectTarget()

  const form = useAuthForm({ name: '', email: '', password: '' }, validateRegister, async (values) => {
    await register({ name: values.name.trim(), email: values.email.trim(), password: values.password })
    navigate(redirectTo, { replace: true })
  })

  if (isAuthenticated) return <Navigate to={redirectTo} replace />

  return (
    <AuthCard
      title="Create account"
      subtitle="Save your details for faster checkout."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={{ from: redirectTo }} className="font-medium text-ink underline underline-offset-2">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        {form.formError ? (
          <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
            {form.formError}
          </p>
        ) : null}
        <FormField id="name" label="Full name" autoComplete="name" {...form.field('name')} />
        <FormField id="email" label="Email" type="email" autoComplete="email" {...form.field('email')} />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          {...form.field('password')}
        />
        <Button type="submit" size="lg" className="w-full" loading={form.submitting}>
          Create account
        </Button>
      </form>
      <GoogleSignIn text="signup_with" onSignedIn={() => navigate(redirectTo, { replace: true })} />
    </AuthCard>
  )
}
