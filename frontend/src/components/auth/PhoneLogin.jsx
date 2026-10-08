import { useEffect, useRef, useState } from 'react'

import { authApi } from '../../api/endpoints'
import { useAuth } from '../../context/AuthContext'
import { formatPhone } from '../../utils/format'
import FormField from '../common/FormField'
import { Button } from '../common/ui'

const PHONE = /^[6-9]\d{9}$/

/** "+91 98450-12345" or "098450 12345" → "9845012345" */
const cleanPhone = (value) => value.replace(/[\s()-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')

/** Seconds left until `until` (a timestamp), counting down once a second. */
function useCountdown(until) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!until) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [until])

  return until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0
}

function FormError({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
      {message}
    </p>
  )
}

/**
 * Sign in or sign up with a mobile number: number → 6-digit code → (new
 * numbers only) name. Calls onSignedIn(user, created) once signed in.
 */
export default function PhoneLogin({ onSignedIn, idPrefix = 'otp' }) {
  const { verifyOtp } = useAuth()
  const [step, setStep] = useState('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [devCode, setDevCode] = useState('')
  const [resendAt, setResendAt] = useState(null)
  const resendIn = useCountdown(resendAt)

  // Each new step puts the cursor in its input (the first one is focused by
  // whatever shows this form).
  const box = useRef(null)
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false
      return
    }
    box.current?.querySelector('[data-autofocus]')?.focus()
  }, [step])

  const fail = (error) => {
    const fieldErrors = error.fieldErrors || {}
    setErrors(fieldErrors)
    setFormError(Object.keys(fieldErrors).length ? '' : error.message)
  }

  const sendCode = async (number) => {
    setBusy(true)
    setFormError('')
    try {
      const { data } = await authApi.requestOtp(number)
      setPhone(data.phone)
      setDevCode(data.devCode || '')
      setResendAt(Date.now() + data.resendIn * 1000)
      setCode('')
      setErrors({})
      setStep('code')
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  const onPhoneSubmit = (event) => {
    event.preventDefault()
    const number = cleanPhone(phone)
    if (!PHONE.test(number)) {
      setErrors({ phone: 'Enter a valid 10-digit mobile number' })
      return
    }
    sendCode(number)
  }

  const finish = async (details) => {
    setBusy(true)
    setFormError('')
    try {
      const result = await verifyOtp({ phone, code, ...details })
      if (result.needsName) {
        setErrors({})
        setStep('name')
        return
      }
      onSignedIn?.(result.user, result.created)
    } catch (error) {
      fail(error)
      // A wrong code on the name step sends them back to fix it.
      if (step === 'name' && !error.fieldErrors?.name) setStep('code')
    } finally {
      setBusy(false)
    }
  }

  const onCodeSubmit = (event) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setErrors({ code: 'Enter the 6-digit code' })
      return
    }
    finish({})
  }

  const onNameSubmit = (event) => {
    event.preventDefault()
    if (name.trim().length < 2) {
      setErrors({ name: 'Enter your name (at least 2 characters)' })
      return
    }
    finish({ name: name.trim() })
  }

  if (step === 'name') {
    return (
      <div ref={box}>
        <form onSubmit={onNameSubmit} noValidate className="space-y-5">
          <p className="text-sm text-ink-soft">{formatPhone(phone)} is verified. What should we call you?</p>
          <FormError message={formError} />
          <FormField
            id={`${idPrefix}-name`}
            label="Full name"
            autoComplete="name"
            data-autofocus
            value={name}
            error={errors.name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Create account
          </Button>
        </form>
      </div>
    )
  }

  if (step === 'code') {
    return (
      <div ref={box}>
        <form onSubmit={onCodeSubmit} noValidate className="space-y-5">
          <p className="text-sm text-ink-soft">
            Enter the 6-digit code sent to <span className="font-medium text-ink">{formatPhone(phone)}</span>.{' '}
            <button
              type="button"
              onClick={() => {
                setStep('phone')
                setFormError('')
                setErrors({})
              }}
              className="font-medium text-ink underline underline-offset-2"
            >
              Change number
            </button>
          </p>
          <FormError message={formError} />
          <FormField
            id={`${idPrefix}-code`}
            label="Verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            data-autofocus
            value={code}
            error={errors.code}
            hint={devCode ? `Test mode, no SMS is sent. Your code is ${devCode}.` : undefined}
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
              if (errors.code) setErrors({})
            }}
          />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Verify and continue
          </Button>
          <p className="text-center text-sm text-muted">
            {resendIn > 0 ? (
              `Resend code in ${resendIn}s`
            ) : (
              <button
                type="button"
                onClick={() => sendCode(phone)}
                disabled={busy}
                className="font-medium text-ink underline underline-offset-2"
              >
                Resend code
              </button>
            )}
          </p>
        </form>
      </div>
    )
  }

  return (
    <div ref={box}>
      <form onSubmit={onPhoneSubmit} noValidate className="space-y-5">
        <FormError message={formError} />
        <div>
          <label htmlFor={`${idPrefix}-phone`} className="block text-sm font-medium">
            Mobile number
          </label>
          <div
            className={`mt-1.5 flex h-12 items-center rounded-lg border bg-surface focus-within:border-ink ${
              errors.phone ? 'border-sale focus-within:border-sale' : 'border-line'
            }`}
          >
            <span className="border-r border-line px-4 text-sm text-ink-soft">+91</span>
            <input
              id={`${idPrefix}-phone`}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              data-autofocus
              value={phone}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? `${idPrefix}-phone-error` : undefined}
              onChange={(event) => {
                setPhone(event.target.value)
                if (errors.phone) setErrors({})
              }}
              className="h-full w-full min-w-0 rounded-r-lg bg-transparent px-4 text-sm focus:outline-none"
            />
          </div>
          {errors.phone ? (
            <p id={`${idPrefix}-phone-error`} className="mt-1.5 text-sm text-sale">
              {errors.phone}
            </p>
          ) : null}
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Get OTP
        </Button>
        <p className="text-xs text-muted">
          We will text you a one-time code. New here? Your account is created after you verify.
        </p>
      </form>
    </div>
  )
}
