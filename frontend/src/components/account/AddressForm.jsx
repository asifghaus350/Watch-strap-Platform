import { useImperativeHandle, useState } from 'react'

import FormField from '../common/FormField'
import { Button } from '../common/ui'
import { INDIAN_STATES } from '../../config/indianStates'
import { validateAddress } from '../../utils/validators'

const EMPTY = {
  fullName: '',
  phone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  isDefault: false,
}

/**
 * Add or edit an address. Validates in the browser first; field errors
 * returned by the API are shown under the same inputs.
 *
 * `handle` (optional ref) exposes `save()`, so a page can save what the
 * customer typed without them pressing "Save address" (checkout does this
 * when the order is placed). It resolves to onSubmit's result, or null
 * when the form has errors.
 *
 * `embedded` (guest checkout) leaves out the default-address box and the
 * buttons: the page reads the fields through `handle` when the order is placed.
 */
export default function AddressForm({ initial, onSubmit, onCancel, handle, embedded = false }) {
  const [values, setValues] = useState({ ...EMPTY, ...initial })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setValues({ ...values, [name]: value })
    if (errors[name]) setErrors({ ...errors, [name]: undefined })
  }

  const field = (name) => ({ value: values[name], onChange: set(name), error: errors[name] })

  const save = async () => {
    setFormError('')

    const clientErrors = validateAddress(values)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length) return null

    setSaving(true)
    try {
      return (await onSubmit({ ...values, addressLine2: values.addressLine2.trim() || undefined })) ?? true
    } catch (error) {
      setErrors(error.fieldErrors || {})
      if (!Object.keys(error.fieldErrors || {}).length) setFormError(error.message)
      return null
    } finally {
      setSaving(false)
    }
  }

  useImperativeHandle(handle, () => ({ save }))

  const submit = (event) => {
    event.preventDefault()
    save()
  }

  return (
    <form onSubmit={submit} noValidate className={embedded ? 'space-y-4' : 'space-y-4 rounded-card border border-line bg-surface p-5 sm:p-6'}>
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="fullName" label="Full name" autoComplete="name" maxLength={100} {...field('fullName')} />
        <FormField
          id="phone"
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          hint="10 digits, used by the courier"
          {...field('phone')}
        />
      </div>

      <FormField
        id="addressLine1"
        label="House number and street"
        autoComplete="address-line1"
        maxLength={200}
        {...field('addressLine1')}
      />
      <FormField
        id="addressLine2"
        label="Area, landmark (optional)"
        autoComplete="address-line2"
        maxLength={200}
        {...field('addressLine2')}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="city" label="City" autoComplete="address-level2" maxLength={100} {...field('city')} />

        <div>
          <label htmlFor="state" className="block text-sm font-medium">
            State
          </label>
          <select
            id="state"
            value={values.state}
            onChange={set('state')}
            autoComplete="address-level1"
            aria-invalid={Boolean(errors.state)}
            aria-describedby={errors.state ? 'state-error' : undefined}
            className={`mt-1.5 h-12 w-full rounded-lg border bg-surface px-3 text-sm focus:outline-none ${
              errors.state ? 'border-sale' : 'border-line focus:border-ink'
            }`}
          >
            <option value="">Choose…</option>
            {INDIAN_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
          {errors.state ? (
            <p id="state-error" className="mt-1.5 text-sm text-sale">
              {errors.state}
            </p>
          ) : null}
        </div>

        <FormField
          id="postalCode"
          label="PIN code"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={7}
          {...field('postalCode')}
        />
      </div>

      {embedded ? null : (
        <>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={values.isDefault} onChange={set('isDefault')} className="size-4 accent-cognac" />
            Use as my default address
          </label>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button type="submit" loading={saving}>
              Save address
            </Button>
            {onCancel ? (
              <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
                Cancel
              </Button>
            ) : null}
          </div>
        </>
      )}
    </form>
  )
}
