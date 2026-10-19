import { useState } from 'react'

import { newsletterApi } from '../../api/endpoints'
import { Button } from './ui'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Newsletter sign-up for dark backgrounds (the homepage section and the
 * footer). `source` tells the store which form was used.
 */
export default function NewsletterForm({ id, source, compact = false }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState({ status: 'idle', message: '' })

  const submit = async (event) => {
    event.preventDefault()
    if (!EMAIL.test(email.trim())) {
      setState({ status: 'error', message: 'Enter a valid email address' })
      return
    }
    setState({ status: 'sending', message: '' })
    try {
      const response = await newsletterApi.subscribe(email.trim(), source)
      setState({ status: 'done', message: response.message })
      setEmail('')
    } catch (error) {
      setState({ status: 'error', message: error.fieldErrors?.email || error.message })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="w-full">
      <label htmlFor={id} className="sr-only">
        Email address
      </label>
      <div className={`flex gap-3 ${compact ? 'flex-row' : 'flex-col sm:flex-row'}`}>
        <input
          id={id}
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            if (state.status === 'error') setState({ status: 'idle', message: '' })
          }}
          aria-invalid={state.status === 'error'}
          aria-describedby={`${id}-status`}
          className={`min-w-0 ${compact ? 'flex-1' : 'w-full sm:flex-1'} rounded-full border border-white/20 bg-white/10 px-5 text-sm text-white placeholder:text-white/50 focus:border-white focus:outline-none ${
            compact ? 'h-11' : 'h-12'
          }`}
        />
        <Button type="submit" variant="accent" size={compact ? 'md' : 'lg'} loading={state.status === 'sending'}>
          Subscribe
        </Button>
      </div>
      <p
        id={`${id}-status`}
        role="status"
        className={`mt-3 min-h-5 text-sm ${state.status === 'error' ? 'text-[#ffb4a8]' : 'text-white/80'}`}
      >
        {state.message}
      </p>
    </form>
  )
}
