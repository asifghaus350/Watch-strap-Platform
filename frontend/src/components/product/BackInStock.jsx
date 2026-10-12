import { useState } from 'react'

import { stockAlertApi } from '../../api/endpoints'
import { useAuth } from '../../context/AuthContext'
import Icon from '../common/Icon'
import { Button } from '../common/ui'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * For a sold-out variant: "Email me when it's back". A signed-in customer
 * with an email needs one click; anyone else types an email.
 */
export default function BackInStock({ variantId }) {
  const { user } = useAuth()
  const [email, setEmail] = useState('')
  const [state, setState] = useState({ status: 'idle', message: '' })
  const askEmail = !user?.email

  const submit = async (event) => {
    event.preventDefault()
    if (askEmail && !EMAIL.test(email.trim())) {
      setState({ status: 'error', message: 'Enter a valid email address' })
      return
    }
    setState({ status: 'sending', message: '' })
    try {
      const response = await stockAlertApi.create(variantId, askEmail ? email.trim() : undefined)
      setState({ status: 'done', message: response.message })
    } catch (error) {
      setState({ status: 'error', message: error.fieldErrors?.email || error.message })
    }
  }

  if (state.status === 'done') {
    return (
      <p role="status" className="flex items-center gap-2 rounded-card bg-forest-soft px-4 py-3 text-sm text-forest">
        <Icon name="check" className="size-4 shrink-0" />
        {state.message}
      </p>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-card border border-line bg-surface p-4">
      <p className="text-sm font-medium">Sold out for now</p>
      <p className="mt-1 text-sm text-ink-soft">
        {askEmail
          ? 'Leave your email and we will tell you once when it is back.'
          : `We will email ${user.email} once when it is back.`}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {askEmail ? (
          <>
            <label htmlFor={`stock-alert-${variantId}`} className="sr-only">
              Your email
            </label>
            <input
              id={`stock-alert-${variantId}`}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                if (state.status === 'error') setState({ status: 'idle', message: '' })
              }}
              aria-invalid={state.status === 'error'}
              className="h-11 min-w-0 flex-1 rounded-full border border-line bg-paper px-4 text-sm focus:border-ink focus:outline-none"
            />
          </>
        ) : null}
        <Button type="submit" variant="outline" loading={state.status === 'sending'}>
          {state.status === 'sending' ? null : <Icon name="mail" className="size-4" />}
          Email me when it is back
        </Button>
      </div>
      {state.status === 'error' ? (
        <p role="alert" className="mt-2 text-sm text-sale">
          {state.message}
        </p>
      ) : null}
    </form>
  )
}
