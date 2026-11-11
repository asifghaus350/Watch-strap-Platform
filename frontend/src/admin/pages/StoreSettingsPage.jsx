import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { settingsApi } from '../../api/endpoints'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { fillAnnouncement } from '../../hooks/useSettings'
import { formatPrice } from '../../utils/format'
import { SelectField, TextAreaField, TextField, ToggleField } from '../components/fields'
import PageHeader, { Panel } from '../components/PageHeader'
import { inputToPaise, paiseToInput } from '../format'
import ImageUploader from '../components/ImageUploader'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^$|^\+?[0-9 -]{8,20}$/
const SOCIAL = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['x', 'X (Twitter)'],
  ['youtube', 'YouTube'],
]
const WHATSAPP = /^$|^[6-9]\d{9}$/
const GSTIN = /^$|^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const HSN = /^\d{4,8}$/
const GST_RATES = [0, 5, 12, 18, 28].map((rate) => ({ value: String(rate), label: `${rate}%` }))
// Whole numbers in a range, as typed: [field, label, min, max].
const COUNTS = [
  ['vintageHoldMinutes', 'Enter 5 to 60 minutes', 5, 60],
  ['returnDaysStrap', 'Enter 0 to 30 days', 0, 30],
  ['returnDaysWatch', 'Enter 0 to 30 days', 0, 30],
  ['returnHoursVintage', 'Enter 0 to 168 hours', 0, 168],
]
const tenDigits = (value) => value.replace(/[\s()-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')

const toForm = (settings) => ({
  storeName: settings.storeName,
  tagline: settings.tagline,
  rebornFooterImage: settings.rebornFooterImage ? [settings.rebornFooterImage] : [],
  supportEmail: settings.supportEmail,
  alertEmail: settings.alertEmail ?? '',
  alertNewOrders: settings.alertNewOrders ?? true,
  alertLowStock: settings.alertLowStock ?? true,
  cartReminders: settings.cartReminders ?? true,
  autoPublishReviews: settings.autoPublishReviews ?? true,
  confirmEmails: settings.confirmEmails ?? false,
  cartReminderHours: String(settings.cartReminderHours ?? 6),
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
  // Selling rules and the GST invoice (M11 Part 4).
  codLimit: paiseToInput(settings.codLimit ?? 1500000),
  vintageHoldMinutes: String(settings.vintageHoldMinutes ?? 15),
  returnDaysStrap: String(settings.returnDaysStrap ?? 7),
  returnDaysWatch: String(settings.returnDaysWatch ?? 7),
  returnHoursVintage: String(settings.returnHoursVintage ?? 48),
  legalName: settings.legalName ?? '',
  gstin: settings.gstin ?? '',
  sellerAddress: settings.sellerAddress ?? '',
  sellerState: settings.sellerState ?? '',
  hsnStrap: settings.hsnStrap ?? '9113',
  hsnWatch: settings.hsnWatch ?? '9102',
  gstRateStrap: String(settings.gstRateStrap ?? 18),
  gstRateWatch: String(settings.gstRateWatch ?? 18),
})

const validate = (values) => {
  const errors = {}
  if (values.storeName.trim().length < 2) errors.storeName = 'Enter the store name'
  if (!EMAIL.test(values.supportEmail.trim())) errors.supportEmail = 'Enter a valid email'
  if (values.alertEmail.trim() && !EMAIL.test(values.alertEmail.trim())) errors.alertEmail = 'Enter a valid email, or leave it empty'
  if (!PHONE.test(values.supportPhone.trim())) errors.supportPhone = 'Enter a valid phone number'
  if (!WHATSAPP.test(tenDigits(values.whatsappNumber.trim()))) errors.whatsappNumber = 'Enter a 10-digit mobile number'
  const threshold = inputToPaise(values.freeShippingThreshold)
  if (threshold === null || Number.isNaN(threshold) || threshold > 10000000) {
    errors.freeShippingThreshold = 'Enter an amount up to ₹1,00,000 (0 makes every order free)'
  }
  const fee = inputToPaise(values.shippingFee)
  if (fee === null || Number.isNaN(fee) || fee > 100000) errors.shippingFee = 'Enter a fee up to ₹1,000'
  const reminderHours = Number(values.cartReminderHours)
  if (!Number.isInteger(reminderHours) || reminderHours < 1 || reminderHours > 72) errors.cartReminderHours = 'Enter 1 to 72 hours'
  const days = Number(values.newArrivalDays)
  if (!Number.isInteger(days) || days < 1 || days > 365) errors.newArrivalDays = 'Enter 1 to 365 days'
  const codLimit = inputToPaise(values.codLimit)
  if (codLimit === null || Number.isNaN(codLimit) || codLimit > 10000000) errors.codLimit = 'Enter an amount up to ₹1,00,000 (0 turns cash on delivery off)'
  for (const [field, message, min, max] of COUNTS) {
    const number = Number(values[field])
    if (values[field].trim() === '' || !Number.isInteger(number) || number < min || number > max) errors[field] = message
  }
  if (!GSTIN.test(values.gstin.trim().toUpperCase())) errors.gstin = 'Enter the 15-character GSTIN, or leave it empty'
  if (!HSN.test(values.hsnStrap.trim())) errors.hsnStrap = 'Enter a 4 to 8 digit HSN code'
  if (!HSN.test(values.hsnWatch.trim())) errors.hsnWatch = 'Enter a 4 to 8 digit HSN code'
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
  rebornFooterImage: values.rebornFooterImage[0] ?? '',
  supportEmail: values.supportEmail.trim(),
  alertEmail: values.alertEmail.trim(),
  alertNewOrders: values.alertNewOrders,
  alertLowStock: values.alertLowStock,
  cartReminders: values.cartReminders,
  autoPublishReviews: values.autoPublishReviews,
  confirmEmails: values.confirmEmails,
  cartReminderHours: Number(values.cartReminderHours),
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
  codLimit: inputToPaise(values.codLimit),
  ...Object.fromEntries(COUNTS.map(([field]) => [field, Number(values[field])])),
  legalName: values.legalName.trim(),
  gstin: values.gstin.trim().toUpperCase(),
  sellerAddress: values.sellerAddress.trim(),
  sellerState: values.sellerState.trim(),
  hsnStrap: values.hsnStrap.trim(),
  hsnWatch: values.hsnWatch.trim(),
  gstRateStrap: Number(values.gstRateStrap),
  gstRateWatch: Number(values.gstRateWatch),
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

          <Panel title="Watch Reborn footer">
            <ImageUploader
              label="Background photo (optional)"
              hint="Shown softly behind the Watch Reborn footer, under a dark green layer so the links stay readable. A wide photo with the subject on the left works best. Only photos you may use."
              value={values.rebornFooterImage}
              onChange={(images) => set('rebornFooterImage', images)}
              max={1}
            />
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

          <Panel title="Team alerts">
            <div className="space-y-4">
              <TextField
                id="alertEmail"
                label="Send alerts to (optional)"
                type="email"
                hint="Empty sends them to the support email. Emails need SMTP set up on the server."
                {...text('alertEmail')}
              />
              <ToggleField
                id="alertNewOrders"
                label="Email me every new order"
                description="Cash on delivery when it is placed; online orders once paid."
                checked={values.alertNewOrders}
                onChange={(value) => set('alertNewOrders', value)}
              />
              <ToggleField
                id="alertLowStock"
                label="Email me when stock runs low"
                description="When a product falls to its low-stock level, and again if it sells out."
                checked={values.alertLowStock}
                onChange={(value) => set('alertLowStock', value)}
              />
            </div>
          </Panel>

          <Panel title="Customer accounts">
            <ToggleField
              id="confirmEmails"
              label="Ask customers to confirm their email"
              description="Off: a new account can shop straight away and no confirmation email is sent. On: we email a link and My account reminds them until they open it. Orders placed as a guest move into an account only once its email is confirmed (or it signs in with Google)."
              checked={values.confirmEmails}
              onChange={(value) => set('confirmEmails', value)}
            />
          </Panel>

          <Panel title="Reviews">
            <ToggleField
              id="autoPublishReviews"
              label="Publish reviews without approval"
              description="Reviews from customers who received the item go live at once. You can still hide one from Reviews. Off: each review waits for your approval."
              checked={values.autoPublishReviews}
              onChange={(value) => set('autoPublishReviews', value)}
            />
          </Panel>

          <Panel title="Cart reminders">
            <div className="space-y-4">
              <ToggleField
                id="cartReminders"
                label="Remind customers about items left in their cart"
                description="One email to a signed-in customer whose cart has not changed for a while, with a link to turn these emails off. Not for carts left longer than 3 days."
                checked={values.cartReminders}
                onChange={(value) => set('cartReminders', value)}
              />
              <TextField id="cartReminderHours" label="Send it after (hours)" type="number" min="1" max="72" inputMode="numeric" hint="1 to 72 hours after the last change to the cart." {...text('cartReminderHours')} />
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

          <Panel title="Selling rules">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="codLimit" label="Cash on delivery up to (₹)" inputMode="decimal" hint="Orders above this are paid online. 0 turns cash on delivery off." {...text('codLimit')} />
              <TextField id="vintageHoldMinutes" label="Vintage hold (minutes)" inputMode="numeric" hint="How long a vintage piece is held for a shopper at checkout" {...text('vintageHoldMinutes')} />
              <TextField id="returnDaysStrap" label="Returns: straps (days)" inputMode="numeric" {...text('returnDaysStrap')} />
              <TextField id="returnDaysWatch" label="Returns: new watches (days)" inputMode="numeric" {...text('returnDaysWatch')} />
              <TextField id="returnHoursVintage" label="Returns: vintage (hours)" inputMode="numeric" hint="Only if the piece is not as described" {...text('returnHoursVintage')} />
            </div>
          </Panel>

          <Panel title="GST invoice">
            <p className="mb-4 text-sm text-muted">Printed on every invoice. Confirm the GSTIN, HSN codes and rates with your CA before going live.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="legalName" label="Legal name" maxLength={120} {...text('legalName')} />
              <TextField id="gstin" label="GSTIN" maxLength={15} {...text('gstin')} />
              <TextField id="hsnStrap" label="HSN for straps" inputMode="numeric" {...text('hsnStrap')} />
              <SelectField id="gstRateStrap" label="GST rate for straps" options={GST_RATES} {...text('gstRateStrap')} />
              <TextField id="hsnWatch" label="HSN for watches" inputMode="numeric" {...text('hsnWatch')} />
              <SelectField id="gstRateWatch" label="GST rate for watches" options={GST_RATES} {...text('gstRateWatch')} />
            </div>
            <div className="mt-4 grid gap-4">
              <TextField id="sellerState" label="State" hint="Same state as the delivery: CGST + SGST; otherwise IGST" maxLength={40} {...text('sellerState')} />
              <TextAreaField id="sellerAddress" label="Registered address" rows={3} maxLength={300} {...text('sellerAddress')} />
            </div>
          </Panel>
        </div>
      </div>

      {/* Always in reach on this long page. */}
      <div className="sticky bottom-0 z-10 -mx-4 flex justify-end border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-card sm:border">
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
