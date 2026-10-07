import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { settingsApi } from '../../api/endpoints'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { fillAnnouncement } from '../../hooks/useSettings'
import { formatPrice } from '../../utils/format'
import { TextField, ToggleField } from '../components/fields'
import PageHeader, { Panel } from '../components/PageHeader'
import { inputToPaise, paiseToInput } from '../format'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^$|^\+?[0-9 -]{8,20}$/
const SOCIAL = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['x', 'X (Twitter)'],
  ['youtube', 'YouTube'],
]
const WHATSAPP = /^$|^[6-9]\d{9}$/
const tenDigits = (value) => value.replace(/[\s()-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')

const toForm = (settings) => ({
  storeName: settings.storeName,
  tagline: settings.tagline,
  supportEmail: settings.supportEmail,
  supportPhone: settings.supportPhone,
  supportHours: settings.supportHours,
  whatsappNumber: settings.whatsappNumber ?? '',
  businessHours: settings.businessHours ?? '',
  announcementVisible: settings.announcement.isVisible,
  messages: [0, 1, 2].map((index) => settings.announcement.messages[index] ?? ''),
  freeShippingThreshold: paiseToInput(settings.freeShippingThreshold),
  shippingFee: paiseToInput(settings.shippingFee),
  newArrivalDays: String(settings.newArrivalDays),
  social: { ...settings.social },
})

const validate = (values) => {
  const errors = {}
  if (values.storeName.trim().length < 2) errors.storeName = 'Enter the store name'
  if (!EMAIL.test(values.supportEmail.trim())) errors.supportEmail = 'Enter a valid email'
  if (!PHONE.test(values.supportPhone.trim())) errors.supportPhone = 'Enter a valid phone number'
  if (!WHATSAPP.test(tenDigits(values.whatsappNumber.trim()))) errors.whatsappNumber = 'Enter a 10-digit mobile number'
  const threshold = inputToPaise(values.freeShippingThreshold)
  if (threshold === null || Number.isNaN(threshold) || threshold > 10000000) {
    errors.freeShippingThreshold = 'Enter an amount up to ₹1,00,000 (0 makes every order free)'
  }
  const fee = inputToPaise(values.shippingFee)
  if (fee === null || Number.isNaN(fee) || fee > 100000) errors.shippingFee = 'Enter a fee up to ₹1,000'
  const days = Number(values.newArrivalDays)
  if (!Number.isInteger(days) || days < 1 || days > 365) errors.newArrivalDays = 'Enter 1 to 365 days'
  for (const [key] of SOCIAL) {
    const url = values.social[key].trim()
    if (url && !/^https:\/\/\S+$/.test(url)) errors[`social.${key}`] = 'Use a full link starting with https://'
  }
  values.messages.forEach((message, index) => {
    if (message.trim().length > 120) errors[`announcement.messages[${index}]`] = 'Keep it under 120 characters'
  })
  return errors
}

const toPayload = (values) => ({
  storeName: values.storeName.trim(),
  tagline: values.tagline.trim(),
  supportEmail: values.supportEmail.trim(),
  supportPhone: values.supportPhone.trim(),
  supportHours: values.supportHours.trim(),
  whatsappNumber: tenDigits(values.whatsappNumber.trim()),
  businessHours: values.businessHours.trim(),
  announcement: {
    isVisible: values.announcementVisible,
    messages: values.messages.map((message) => message.trim()).filter(Boolean),
  },
  freeShippingThreshold: inputToPaise(values.freeShippingThreshold),
  shippingFee: inputToPaise(values.shippingFee),
  newArrivalDays: Number(values.newArrivalDays),
  social: Object.fromEntries(SOCIAL.map(([key]) => [key, values.social[key].trim()])),
})

function SettingsForm({ settings, onSaved }) {
  const [values, setValues] = useState(() => toForm(settings))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })
  const threshold = inputToPaise(values.freeShippingThreshold)
  const preview = { freeShippingThreshold: Number.isFinite(threshold) ? threshold : settings.freeShippingThreshold }

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) return setFormError('Please fix the highlighted fields.')

    setSaving(true)
    try {
      const { data } = await settingsApi.update(toPayload(values))
      onSaved(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {formError ? (
        <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <div className="min-w-0 space-y-6">
          <Panel title="Store">
            <div className="space-y-4">
              <TextField id="storeName" label="Store name" maxLength={60} {...text('storeName')} />
              <TextField id="tagline" label="Tagline (optional)" hint="Shown in the footer" maxLength={120} {...text('tagline')} />
            </div>
          </Panel>

          <Panel title="Customer support">
            <div className="space-y-4">
              <TextField id="supportEmail" label="Support email" type="email" {...text('supportEmail')} />
              <TextField id="supportPhone" label="Support phone (optional)" inputMode="tel" placeholder="+91 98450 12345" {...text('supportPhone')} />
              <TextField id="supportHours" label="Reply time (optional)" maxLength={80} placeholder="We reply within 1 business day" {...text('supportHours')} />
              <TextField
                id="whatsappNumber"
                label="WhatsApp number (optional)"
                inputMode="tel"
                placeholder="98450 12345"
                hint="Shows “Chat with us on WhatsApp” in the footer"
                {...text('whatsappNumber')}
              />
              <TextField id="businessHours" label="Opening hours (optional)" maxLength={80} placeholder="10 AM to 7 PM, Monday to Saturday" {...text('businessHours')} />
            </div>
          </Panel>

          <Panel title="Social links">
            <div className="space-y-4">
              {SOCIAL.map(([key, label]) => (
                <TextField
                  key={key}
                  id={`social-${key}`}
                  label={`${label} (optional)`}
                  placeholder={`https://${key}.com/yourstore`}
                  value={values.social[key]}
                  error={errors[`social.${key}`]}
                  onChange={(event) => set('social', { ...values.social, [key]: event.target.value })}
                />
              ))}
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Delivery">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="freeShippingThreshold"
                label="Free delivery from (₹)"
                inputMode="decimal"
                hint="Orders at or above this, after discounts, ship free"
                {...text('freeShippingThreshold')}
              />
              <TextField id="shippingFee" label="Delivery fee below that (₹)" inputMode="decimal" {...text('shippingFee')} />
            </div>
          </Panel>

          <Panel title="Announcement bar">
            <div className="space-y-4">
              <ToggleField
                id="announcementVisible"
                label="Show the announcement bar"
                description="The thin bar above the header. Phones show only the first message."
                checked={values.announcementVisible}
                onChange={(value) => set('announcementVisible', value)}
              />
              {values.messages.map((message, index) => (
                <TextField
                  key={index}
                  id={`message-${index}`}
                  label={`Message ${index + 1}${index ? ' (optional)' : ''}`}
                  maxLength={120}
                  value={message}
                  error={errors[`announcement.messages[${index}]`]}
                  hint={
                    message.includes('{freeShipping}')
                      ? `Shows as: ${fillAnnouncement(message, preview)}`
                      : index === 0
                        ? 'Write {freeShipping} to show the free-delivery amount'
                        : undefined
                  }
                  onChange={(event) => set('messages', values.messages.map((item, i) => (i === index ? event.target.value : item)))}
                />
              ))}
            </div>
          </Panel>

          <Panel title="Merchandising">
            <TextField
              id="newArrivalDays"
              label="New arrival for (days)"
              inputMode="numeric"
              hint="Products added within this many days get the New badge and appear in New arrivals"
              {...text('newArrivalDays')}
            />
          </Panel>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          Save settings
        </Button>
      </div>
    </form>
  )
}

export default function StoreSettingsPage() {
  useDocumentTitle('Store settings · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => settingsApi.get().then((envelope) => envelope.data) })

  const saved = (data) => {
    queryClient.setQueryData(['settings'], data)
    queryClient.invalidateQueries({ queryKey: ['cart'] })
    toast.show(`Settings saved. Free delivery from ${formatPrice(data.freeShippingThreshold)}.`)
  }

  return (
    <div>
      <PageHeader title="Store settings" description="Contact details, delivery charges and the announcement bar customers see." />
      {settings.isError ? (
        <ErrorState error={settings.error} onRetry={settings.refetch} />
      ) : settings.isLoading ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : (
        <SettingsForm key={settings.data.updatedAt ?? 'defaults'} settings={settings.data} onSaved={saved} />
      )}
    </div>
  )
}
