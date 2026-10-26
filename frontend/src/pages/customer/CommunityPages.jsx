import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'

import { cartApi, galleryApi, newsletterApi, supportApi } from '../../api/endpoints'
import FormField from '../../components/common/FormField'
import Icon from '../../components/common/Icon'
import { Modal } from '../../components/common/Modal'
import Pagination from '../../components/common/Pagination'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useOrders } from '../../hooks/useOrders'
import { useSettings } from '../../hooks/useSettings'
import { GALLERY_STATUS, SUPPORT_TOPICS, photoProblem } from '../../utils/community'
import { accountContact } from '../../utils/format'
import { thumbnail } from '../../utils/images'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^[6-9]\d{9}$/
const cleanPhone = (value) => value.replace(/[\s()-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')

const inputClass = (error) =>
  `mt-1.5 w-full rounded-lg border bg-surface px-4 text-sm focus:outline-none ${error ? 'border-sale focus:border-sale' : 'border-line focus:border-ink'}`

/** A labelled <select> or <textarea> styled like FormField. */
function Field({ id, label, error, hint, as = 'select', children, ...props }) {
  const Control = as
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <Control
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`${inputClass(error)} ${as === 'textarea' ? 'py-3' : 'h-12'}`}
        {...props}
      >
        {children}
      </Control>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-sale">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function FormError({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
      {message}
    </p>
  )
}

/* ---------------------------------------------------------------- Gallery */

function SharePhotoForm({ onDone }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const picker = useRef(null)
  const straps = useQuery({
    queryKey: ['gallery', 'myStraps'],
    queryFn: () => galleryApi.myStraps().then((envelope) => envelope.data),
  })
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [values, setValues] = useState({ watchName: '', productId: '', caption: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const choose = (event) => {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    const problem = photoProblem(chosen)
    if (problem) {
      setErrors({ ...errors, image: problem })
      return
    }
    setFile(chosen)
    setPreview(URL.createObjectURL(chosen))
    setErrors({ ...errors, image: undefined })
  }

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    if (!file) {
      setErrors({ ...errors, image: 'Choose a photo of your strap' })
      return
    }
    setBusy(true)
    try {
      const { data } = await galleryApi.upload(file)
      await galleryApi.submit({
        image: data[0].url,
        caption: values.caption.trim(),
        watchName: values.watchName.trim(),
        ...(values.productId ? { productId: values.productId } : {}),
      })
      queryClient.invalidateQueries({ queryKey: ['gallery', 'mine'] })
      toast.show('Thanks! Your photo will appear once we have approved it.')
      onDone()
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(Object.keys(error.fieldErrors || {}).length ? '' : error.message)
    } finally {
      setBusy(false)
    }
  }

  const set = (name) => (event) => setValues({ ...values, [name]: event.target.value })

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <FormError message={formError} />
      <div>
        <p className="text-sm font-medium">Photo</p>
        <div className="mt-1.5 flex items-center gap-4">
          <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-line bg-sand">
            {preview ? (
              <img src={preview} alt="Your photo" className="size-full object-cover" />
            ) : (
              <Icon name="watch" className="size-6 text-muted" />
            )}
          </span>
          <div>
            <input
              ref={picker}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose a photo of your strap"
              onChange={choose}
            />
            <Button type="button" variant="outline" onClick={() => picker.current?.click()}>
              {file ? 'Choose another' : 'Choose a photo'}
            </Button>
            <p className="mt-1.5 text-xs text-muted">JPG, PNG or WebP, up to 5 MB.</p>
          </div>
        </div>
        {errors.image ? <p className="mt-1.5 text-sm text-sale">{errors.image}</p> : null}
      </div>
      <FormField
        id="photo-watch"
        label="Your watch (optional)"
        placeholder="e.g. Seiko Presage"
        maxLength={80}
        value={values.watchName}
        error={errors.watchName}
        onChange={set('watchName')}
      />
      {straps.data?.length ? (
        <Field
          id="photo-strap"
          label="Which strap? (optional)"
          value={values.productId}
          error={errors.productId}
          onChange={set('productId')}
        >
          <option value="">Not saying</option>
          {straps.data.map((product) => (
            <option key={product._id} value={product._id}>
              {product.name}
            </option>
          ))}
        </Field>
      ) : null}
      <Field
        id="photo-caption"
        as="textarea"
        rows={3}
        maxLength={200}
        label="Caption (optional)"
        value={values.caption}
        error={errors.caption}
        onChange={set('caption')}
      />
      <p className="text-xs text-muted">We check every photo before it appears. Your first name and initial are shown with it.</p>
      <Button type="submit" size="lg" className="w-full" loading={busy}>
        Send photo
      </Button>
    </form>
  )
}

function MyPhotos() {
  const toast = useToast()
  const mine = useQuery({ queryKey: ['gallery', 'mine'], queryFn: () => galleryApi.mine().then((envelope) => envelope.data) })
  if (!mine.data?.length) return null

  const remove = async (photo) => {
    try {
      await galleryApi.remove(photo._id)
      mine.refetch()
      toast.show('Photo removed')
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    }
  }

  return (
    <section aria-labelledby="my-photos" className="mt-14">
      <h2 id="my-photos" className="text-2xl">
        Your photos
      </h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {mine.data.map((photo) => (
          <li key={photo._id} className="flex gap-4 rounded-card border border-line bg-surface p-3">
            <img
              src={thumbnail(photo.image)}
              alt={photo.caption || 'Your strap photo'}
              className="size-20 shrink-0 rounded-md object-cover"
            />
            <div className="min-w-0 flex-1 text-sm">
              <Badge tone={GALLERY_STATUS[photo.status].tone}>{GALLERY_STATUS[photo.status].label}</Badge>
              {photo.caption ? <p className="mt-2 line-clamp-2 text-ink-soft">{photo.caption}</p> : null}
              {photo.status === 'rejected' && photo.moderationNote ? (
                <p className="mt-1 text-xs text-sale">Reason: {photo.moderationNote}</p>
              ) : null}
              <button
                type="button"
                onClick={() => remove(photo)}
                className="mt-2 text-xs font-medium text-ink-soft underline underline-offset-2 hover:text-ink"
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function GalleryPage() {
  useDocumentTitle('Customer gallery')
  const { isAuthenticated } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [sharing, setSharing] = useState(false)
  const page = Number(searchParams.get('page')) || 1
  const photos = useQuery({ queryKey: ['gallery', 'list', page], queryFn: () => galleryApi.list({ page, limit: 12 }) })

  const share = isAuthenticated ? (
    <Button onClick={() => setSharing(true)}>
      <Icon name="plus" className="size-4" />
      Share your strap
    </Button>
  ) : (
    <Button to="/login" state={{ from: '/gallery' }} variant="outline">
      Sign in to share your strap
    </Button>
  )

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">Customer gallery</p>
          <h1 className="mt-2 text-3xl sm:text-4xl">Straps on real wrists</h1>
          <p className="mt-3 max-w-2xl text-ink-soft">
            Photos from customers, of the straps they bought on the watches they wear.
          </p>
        </div>
        {share}
      </div>

      <div className="mt-10">
        {photos.isError ? (
          <ErrorState error={photos.error} onRetry={photos.refetch} />
        ) : photos.isLoading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="aspect-square w-full" />
            ))}
          </div>
        ) : photos.data.data.length === 0 ? (
          <EmptyState title="No photos yet" text="Be the first to share how your strap looks." action={share} />
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
              {photos.data.data.map((photo) => (
                <li key={photo._id}>
                  <figure>
                    <img
                      src={thumbnail(photo.image)}
                      alt={photo.caption || `Strap photo from ${photo.author}`}
                      loading="lazy"
                      className="aspect-square w-full rounded-card bg-sand object-cover"
                    />
                    <figcaption className="mt-3 text-sm">
                      {photo.caption ? <p className="line-clamp-3 text-ink">{photo.caption}</p> : null}
                      <p className="mt-1 text-xs text-muted">
                        {photo.author}
                        {photo.watchName ? ` · on a ${photo.watchName}` : ''}
                      </p>
                      {photo.product ? (
                        <Link
                          to={`/products/${photo.product.slug}`}
                          className="mt-1 inline-block text-xs font-medium text-ink underline-offset-2 hover:underline"
                        >
                          {photo.product.name}
                        </Link>
                      ) : null}
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
            <Pagination
              page={page}
              totalPages={photos.data.meta.totalPages}
              onChange={(next) => setSearchParams(next > 1 ? { page: String(next) } : {})}
            />
          </>
        )}
      </div>

      {isAuthenticated ? <MyPhotos /> : null}

      <Modal open={sharing} title="Share your strap" onClose={() => setSharing(false)}>
        <SharePhotoForm onDone={() => setSharing(false)} />
      </Modal>
    </div>
  )
}

/* ---------------------------------------------------------------- Contact */

export function ContactPage() {
  useDocumentTitle('Contact us')
  const { user, isAuthenticated } = useAuth()
  const settings = useSettings()
  const orders = useOrders(1, { enabled: isAuthenticated })
  const myOrders = isAuthenticated ? orders.data?.data || [] : []
  // "Request a return" on an order page fills in the topic, order and subject (M11 Part 4).
  const [query] = useSearchParams()
  const [values, setValues] = useState(() => ({
    name: '',
    email: '',
    phone: '',
    topic: SUPPORT_TOPICS.some((topic) => topic.value === query.get('topic')) ? query.get('topic') : 'order',
    orderId: /^[a-f0-9]{24}$/.test(query.get('order') || '') ? query.get('order') : '',
    subject: (query.get('subject') || '').slice(0, 120),
    message: '',
  }))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(null)

  const set = (name) => (event) => {
    setValues({ ...values, [name]: event.target.value })
    if (errors[name]) setErrors({ ...errors, [name]: undefined })
  }

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = {}
    if (!isAuthenticated) {
      if (values.name.trim().length < 2) found.name = 'Enter your name'
      if (values.email.trim() && !EMAIL.test(values.email.trim())) found.email = 'Enter a valid email address'
      if (values.phone.trim() && !PHONE.test(cleanPhone(values.phone))) found.phone = 'Enter a valid 10-digit mobile number'
      if (!values.email.trim() && !values.phone.trim()) found.email = 'Leave an email or a mobile number so we can reply'
    }
    if (values.subject.trim().length < 3) found.subject = 'Add a short subject'
    if (values.message.trim().length < 10) found.message = 'Write at least 10 characters'
    setErrors(found)
    if (Object.keys(found).length) return

    const body = { topic: values.topic, subject: values.subject.trim(), message: values.message.trim() }
    if (!isAuthenticated) {
      body.name = values.name.trim()
      if (values.email.trim()) body.email = values.email.trim()
      if (values.phone.trim()) body.phone = values.phone.trim()
    }
    if (values.orderId) body.orderId = values.orderId

    setBusy(true)
    try {
      const { data } = await supportApi.create(body)
      setSent(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(Object.keys(error.fieldErrors || {}).length ? '' : error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container-page grid gap-10 py-10 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">Contact us</p>
        <h1 className="mt-2 text-3xl sm:text-4xl">How can we help?</h1>
        <p className="mt-3 text-ink-soft">
          Questions about fit, an order or a return: send us a message.{' '}
          {(settings.supportHours || 'We reply within one business day').replace(/\.?$/, '.')}
        </p>

        {sent ? (
          <div role="status" className="mt-8 rounded-card border border-line bg-surface p-6">
            <p className="flex items-center gap-2 font-medium">
              <Icon name="check" className="size-5 text-forest" />
              Thanks! Request {sent.requestNumber} has reached our team.
            </p>
            <p className="mt-2 text-sm text-ink-soft">
              {isAuthenticated
                ? 'You can follow the conversation and write again from My requests.'
                : sent.followPath
                  ? 'Read our replies and write back on your request page. If you left an email, we have sent you its link too.'
                  : 'We will reply to the email or mobile number you left.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {isAuthenticated ? <Button to={`/account/support/${sent._id}`}>See my request</Button> : null}
              {!isAuthenticated && sent.followPath ? <Button to={sent.followPath}>Follow my request</Button> : null}
              <Button
                variant="outline"
                onClick={() => {
                  setSent(null)
                  setValues({ ...values, orderId: '', subject: '', message: '' })
                }}
              >
                Send another message
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-8 space-y-5">
            <FormError message={formError} />
            {isAuthenticated ? (
              <p className="rounded-lg bg-sand px-4 py-3 text-sm text-ink-soft">
                Signed in as {user.name} ({accountContact(user)}). Replies appear in{' '}
                <Link to="/account/support" className="font-medium text-ink underline underline-offset-2">
                  My requests
                </Link>
                .
              </p>
            ) : (
              <>
                <FormField
                  id="contact-name"
                  label="Your name"
                  autoComplete="name"
                  value={values.name}
                  error={errors.name}
                  onChange={set('name')}
                />
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField
                    id="contact-email"
                    label="Email"
                    type="email"
                    autoComplete="email"
                    value={values.email}
                    error={errors.email}
                    onChange={set('email')}
                  />
                  <FormField
                    id="contact-phone"
                    label="Mobile (optional)"
                    type="tel"
                    autoComplete="tel-national"
                    value={values.phone}
                    error={errors.phone}
                    onChange={set('phone')}
                  />
                </div>
              </>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id="contact-topic"
                label="What is it about?"
                value={values.topic}
                error={errors.topic}
                onChange={set('topic')}
              >
                {SUPPORT_TOPICS.map((topic) => (
                  <option key={topic.value} value={topic.value}>
                    {topic.label}
                  </option>
                ))}
              </Field>
              {myOrders.length ? (
                <Field
                  id="contact-order"
                  label="Order (optional)"
                  value={values.orderId}
                  error={errors.orderId}
                  onChange={set('orderId')}
                >
                  <option value="">No order</option>
                  {myOrders.map((order) => (
                    <option key={order._id} value={order._id}>
                      {order.orderNumber}
                    </option>
                  ))}
                </Field>
              ) : null}
            </div>
            <FormField
              id="contact-subject"
              label="Subject"
              maxLength={120}
              value={values.subject}
              error={errors.subject}
              onChange={set('subject')}
            />
            <Field
              id="contact-message"
              as="textarea"
              rows={6}
              maxLength={3000}
              label="Message"
              value={values.message}
              error={errors.message}
              onChange={set('message')}
            />
            <Button type="submit" size="lg" loading={busy}>
              Send message
            </Button>
          </form>
        )}
      </div>

      <aside className="h-fit space-y-4 rounded-card border border-line bg-surface p-6 text-sm">
        <p className="font-medium">Other ways to reach us</p>
        {settings.supportEmail ? (
          <a
            href={`mailto:${settings.supportEmail}`}
            className="flex items-center gap-2 [overflow-wrap:anywhere] text-ink-soft hover:text-ink"
          >
            <Icon name="mail" className="size-4 shrink-0" />
            {settings.supportEmail}
          </a>
        ) : null}
        {settings.supportPhone ? (
          <a
            href={`tel:${settings.supportPhone.replace(/[^\d+]/g, '')}`}
            className="flex items-center gap-2 text-ink-soft hover:text-ink"
          >
            <Icon name="phone" className="size-4 shrink-0" />
            {settings.supportPhone}
          </a>
        ) : null}
        {settings.businessHours ? (
          <p className="flex items-start gap-2 text-ink-soft">
            <Icon name="clock" className="mt-0.5 size-4 shrink-0" />
            {settings.businessHours}
          </p>
        ) : null}
        <p className="border-t border-line pt-4 text-ink-soft">
          Many answers are already in our{' '}
          <Link to="/faq" className="font-medium text-ink underline underline-offset-2">
            FAQ
          </Link>
          .
        </p>
      </aside>
    </div>
  )
}

/* ------------------------------------------------------------ Unsubscribe */

export function UnsubscribePage() {
  useDocumentTitle('Unsubscribe')
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [state, setState] = useState({ status: 'idle', message: '' })

  const unsubscribe = async () => {
    setState({ status: 'sending', message: '' })
    try {
      const { data } = await newsletterApi.unsubscribe(token)
      setState({ status: 'done', message: `${data.email} will not get our newsletter any more.` })
    } catch (error) {
      setState({ status: 'error', message: error.message })
    }
  }

  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-md text-center">
        <h1 className="text-3xl">Newsletter</h1>
        {!token ? (
          <p className="mt-4 text-ink-soft">This unsubscribe link is missing its code. Please use the link from the email.</p>
        ) : state.status === 'done' ? (
          <div role="status" className="mt-6">
            <p className="font-medium">You have been unsubscribed.</p>
            <p className="mt-2 text-sm text-ink-soft">{state.message}</p>
            <Button to="/" variant="outline" className="mt-6">
              Back to the shop
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-4 text-ink-soft">Stop getting our newsletter? You can sign up again any time.</p>
            {state.status === 'error' ? (
              <p role="alert" className="mt-4 text-sm text-sale">
                {state.message}
              </p>
            ) : null}
            <Button className="mt-6" size="lg" loading={state.status === 'sending'} onClick={unsubscribe}>
              Unsubscribe
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

/** The cart reminder email's "turn them off" link (E50): one click, nothing to sign in to. */
export function CartRemindersOffPage() {
  useDocumentTitle('Cart reminders')
  const [searchParams] = useSearchParams()
  const userId = searchParams.get('u') || ''
  const key = searchParams.get('key') || ''
  const [state, setState] = useState({ status: 'idle', message: '' })

  const turnOff = async () => {
    setState({ status: 'sending', message: '' })
    try {
      await cartApi.remindersOff(userId, key)
      setState({ status: 'done', message: '' })
    } catch (error) {
      setState({ status: 'error', message: error.message })
    }
  }

  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-md text-center">
        <h1 className="text-3xl">Cart reminders</h1>
        {!userId || !key ? (
          <p className="mt-4 text-ink-soft">This link is missing its code. Please use the link from the email.</p>
        ) : state.status === 'done' ? (
          <div role="status" className="mt-6">
            <p className="font-medium">Cart reminder emails are off.</p>
            <p className="mt-2 text-sm text-ink-soft">You can turn them back on in your profile any time.</p>
            <Button to="/" variant="outline" className="mt-6">
              Back to the shop
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-4 text-ink-soft">Stop the emails about items left in your cart? Your cart itself stays as it is.</p>
            {state.status === 'error' ? (
              <p role="alert" className="mt-4 text-sm text-sale">
                {state.message}
              </p>
            ) : null}
            <Button className="mt-6" size="lg" loading={state.status === 'sending'} onClick={turnOff}>
              Turn off cart reminders
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
