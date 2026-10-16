import { useState } from 'react'

import { adminUserApi } from '../../api/endpoints'
import { Button } from '../../components/common/ui'
import { validateRegister } from '../../utils/validators'
import { SelectField, TextField } from './fields'

// Staff roles (D45): what each may do in this panel.
const ROLES = [
  { value: 'customer', label: 'Customer: shops in the store' },
  { value: 'support', label: 'Support: orders, customers, reviews and the support inbox' },
  { value: 'operations', label: 'Operations: orders and shipping, products and stock' },
  { value: 'admin', label: 'Admin: everything, including settings, offers and staff' },
]

/**
 * New account (name, email, password, role), or an existing one's name and
 * role. Email and password belong to the account holder and are not edited
 * here.
 */
export default function UserForm({ user, isSelf = false, onSaved, onCancel }) {
  const [values, setValues] = useState({
    name: user?.name ?? '',
    email: '',
    password: '',
    role: user?.role ?? 'customer',
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name) => (event) => {
    setValues({ ...values, [name]: event.target.value })
    if (errors[name]) setErrors({ ...errors, [name]: undefined })
  }

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = user
      ? values.name.trim().length < 2
        ? { name: 'Name must be at least 2 characters' }
        : {}
      : validateRegister(values)
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const { data } = user
        ? await adminUserApi.update(user._id, { name: values.name.trim(), role: values.role })
        : await adminUserApi.create({ name: values.name.trim(), email: values.email.trim(), password: values.password, role: values.role })
      onSaved(data.user)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      if (!Object.keys(error.fieldErrors || {}).length) setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-3 py-2.5 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <TextField id="userName" label="Full name" autoComplete="off" value={values.name} onChange={set('name')} error={errors.name} data-autofocus />
      {user ? null : (
        <>
          <TextField id="userEmail" label="Email" type="email" autoComplete="off" value={values.email} onChange={set('email')} error={errors.email} />
          <TextField
            id="userPassword"
            label="Temporary password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters. Share it privately; they can change it after signing in."
            value={values.password}
            onChange={set('password')}
            error={errors.password}
          />
        </>
      )}
      <SelectField
        id="userRole"
        label="Role"
        options={ROLES}
        value={values.role}
        onChange={set('role')}
        disabled={isSelf}
        hint={isSelf ? 'You cannot remove your own staff access.' : undefined}
        error={errors.role}
      />

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {user ? 'Save changes' : 'Create account'}
        </Button>
      </div>
    </form>
  )
}
