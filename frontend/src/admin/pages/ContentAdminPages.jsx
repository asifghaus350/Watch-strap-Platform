import { useRef, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { adminCatalogApi, adminContentApi } from '../../api/endpoints'
import { Badge, Button } from '../../components/common/ui'
import RichText from '../../components/content/RichText'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useSettings } from '../../hooks/useSettings'
import { formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import { FilterSelect, SearchInput, SelectField, TextAreaField, TextField, ToggleField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import { Modal } from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { slugify } from '../format'
import { useListParams } from '../hooks/useListParams'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
]
const STATUS_TONE = { draft: 'info', published: 'new', archived: 'muted' }
const FAQ_CATEGORIES = ['Orders & delivery', 'Fit & sizing', 'Payments', 'Returns & warranty', 'Strap care', 'Account']

const FORMAT_HELP = '## Heading · - list item · 1. step · **bold** · *italic* · [link text](/path or https://…) · ![caption](image address) on its own line · {freeShipping} {shippingFee} {codLimit} {returnDaysStrap} {returnDaysWatch} {returnHoursVintage} fill in from Settings'

/** A date as <input type="datetime-local"> in the viewer's time zone. */
const toLocalInput = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000).toISOString().slice(0, 16)
}

function StatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status}</Badge>
}

/** A text area with a Write / Preview switch that shows the storefront rendering. */
/** Text with light formatting, a preview tab and "Insert image" (also used for newsletters). */
export function BodyEditor({ id, label, value, onChange, error, rows = 14, maxLength }) {
  const [tab, setTab] = useState('write')
  const { freeShippingThreshold, shippingFee } = useSettings()
  const textarea = useRef(null)
  const picker = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  /** Uploads a photo and puts "![caption](address)" on its own line at the cursor. */
  const insertImage = async (file) => {
    if (!file) return
    setUploading(true)
    setUploadError('')
    try {
      const { data } = await adminCatalogApi.uploadImages([file])
      const at = textarea.current?.selectionStart ?? value.length
      const before = value.slice(0, at).replace(/\s*$/, '')
      const after = value.slice(at).replace(/^\s*/, '')
      const line = `![${file.name.replace(/\.[^.]+$/, '').replace(/[[\]]/g, '')}](${data[0].url})`
      onChange([before, line, after].filter(Boolean).join('\n\n'))
      setTab('write')
    } catch (err) {
      setUploadError(err.message)
    } finally {
      setUploading(false)
      if (picker.current) picker.current.value = ''
    }
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" loading={uploading} onClick={() => picker.current?.click()}>
          Insert image
        </Button>
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          aria-label={`${label}: insert an image`}
          onChange={(event) => insertImage(event.target.files?.[0])}
        />
        <div role="tablist" aria-label={`${label} view`} className="flex rounded-full bg-sand p-0.5 text-xs">
          {['write', 'preview'].map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
              className={`rounded-full px-3 py-1 capitalize ${tab === name ? 'bg-surface shadow-sm' : 'text-ink-soft'}`}
            >
              {name}
            </button>
          ))}
        </div>
        </div>
      </div>
      {uploadError ? (
        <p role="alert" className="mt-1.5 text-sm text-sale">
          {uploadError}
        </p>
      ) : null}
      {tab === 'write' ? (
        <textarea
          ref={textarea}
          id={id}
          rows={rows}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-help`}
          className={`mt-1.5 w-full rounded-lg border bg-surface px-4 py-3 font-mono text-sm focus:outline-none ${
            error ? 'border-sale' : 'border-line focus:border-ink'
          }`}
        />
      ) : (
        <div className="mt-1.5 max-h-[28rem] min-h-40 overflow-y-auto rounded-lg border border-line bg-paper px-5 py-4" aria-label={`${label} preview`}>
          {value.trim() ? <RichText text={value} values={{ freeShippingThreshold, shippingFee }} /> : <p className="text-sm text-muted">Nothing to preview yet.</p>}
        </div>
      )}
      {error ? (
        <p className="mt-1.5 text-sm text-sale">{error}</p>
      ) : (
        <p id={`${id}-help`} className="mt-1.5 text-xs text-muted">
          {FORMAT_HELP}
        </p>
      )}
    </div>
  )
}

function FormError({ message }) {
  return message ? (
    <p role="alert" className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale">
      {message}
    </p>
  ) : null
}

/** Shared form state: values, field errors, a form-level error and saving. */
function useForm(initial) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current))
  }
  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  const submit = (validate, save) => async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) return setFormError('Please fix the highlighted fields.')
    setSaving(true)
    try {
      await save(values)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
      setSaving(false)
    }
  }

  return { values, set, text, errors, formError, saving, submit }
}

function FormButtons({ onCancel, saving, label }) {
  return (
    <div className="flex justify-end gap-2 border-t border-line pt-4">
      <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" loading={saving}>
        {label}
      </Button>
    </div>
  )
}

const nextStatusAction = (status) =>
  status === 'published' ? { status: 'draft', label: 'Unpublish' } : { status: 'published', label: 'Publish' }

/* ---------- Pages ---------- */

/** How the page looks in search results and link previews. */
function SearchFields({ idPrefix, values, set, text, withImage = false }) {
  return (
    <fieldset className="space-y-4 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-medium">Search and sharing (optional)</legend>
      <TextAreaField
        id={`${idPrefix}SeoDescription`}
        label="Search description"
        rows={2}
        maxLength={160}
        hint={`${values.seoDescription.length}/160 · shown by Google under the title; the summary is used when empty`}
        {...text('seoDescription')}
      />
      {withImage ? (
        <ImageUploader label="Share image" hint="Shown when the page is shared on WhatsApp or social media" value={values.shareImage} onChange={(images) => set('shareImage', images)} max={1} />
      ) : null}
    </fieldset>
  )
}

function PageForm({ page, onSaved, onCancel }) {
  const [followTitle, setFollowTitle] = useState(!page)
  const form = useForm({
    title: page?.title ?? '',
    slug: page?.slug ?? '',
    summary: page?.summary ?? '',
    seoDescription: page?.seoDescription ?? '',
    shareImage: page?.shareImage ? [page.shareImage] : [],
    body: page?.body ?? '',
    placement: page?.placement ?? 'help',
    sortOrder: String(page?.sortOrder ?? 0),
    status: page?.status ?? 'draft',
  })
  const { values, set, text } = form

  const validate = (v) => {
    const errors = {}
    if (!v.title.trim()) errors.title = 'Enter a title'
    if (!SLUG.test(v.slug)) errors.slug = 'Use lowercase letters, numbers and hyphens'
    if (!v.body.trim()) errors.body = 'Write the page text'
    return errors
  }

  const save = async (v) => {
    const payload = {
      ...v,
      title: v.title.trim(),
      summary: v.summary.trim(),
      seoDescription: v.seoDescription.trim(),
      shareImage: v.shareImage[0] ?? null,
      sortOrder: Number(v.sortOrder) || 0,
    }
    const { data } = page ? await adminContentApi.updatePage(page._id, payload) : await adminContentApi.createPage(payload)
    onSaved(data)
  }

  return (
    <form onSubmit={form.submit(validate, save)} noValidate className="space-y-5">
      <FormError message={form.formError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="pageTitle"
          label="Title"
          maxLength={120}
          {...text('title')}
          onChange={(event) => {
            set('title', event.target.value)
            if (followTitle) set('slug', slugify(event.target.value))
          }}
          data-autofocus
        />
        <TextField
          id="pageSlug"
          label="Address"
          hint={`/pages/${values.slug || 'your-page'}`}
          {...text('slug')}
          onChange={(event) => {
            setFollowTitle(false)
            set('slug', event.target.value)
          }}
        />
      </div>
      <TextField id="pageSummary" label="Summary (optional)" maxLength={200} hint="One line under the title" {...text('summary')} />
      <BodyEditor id="pageBody" label="Page text" value={values.body} onChange={(value) => set('body', value)} error={form.errors.body} maxLength={20000} />
      <SearchFields idPrefix="page" values={values} set={set} text={text} withImage />
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          id="pagePlacement"
          label="Linked from"
          value={values.placement}
          onChange={(event) => set('placement', event.target.value)}
          options={[
            { value: 'help', label: 'Help column' },
            { value: 'policy', label: 'Policies (bottom bar)' },
            { value: 'guide', label: 'Brand guides (Watch brands menu)' },
            { value: 'hidden', label: 'Not linked' },
          ]}
        />
        <TextField id="pageOrder" label="Order in its list" inputMode="numeric" {...text('sortOrder')} />
        <SelectField id="pageStatus" label="Status" value={values.status} onChange={(event) => set('status', event.target.value)} options={STATUS_OPTIONS} />
      </div>
      <FormButtons onCancel={onCancel} saving={form.saving} label={page ? 'Save page' : 'Create page'} />
    </form>
  )
}

export function PagesAdminPage() {
  useDocumentTitle('Pages · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [editing, setEditing] = useState(null)
  const params = { status: list.get('status'), search: list.get('search') }
  const pages = useQuery({ queryKey: ['admin', 'pages', params], queryFn: () => adminContentApi.pages(params), placeholderData: keepPreviousData })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'pages'] })
    queryClient.invalidateQueries({ queryKey: ['pages'] })
    queryClient.invalidateQueries({ queryKey: ['page'] })
  }
  const open = async (row) => setEditing((await adminContentApi.page(row._id)).data)
  const changeStatus = async (row) => {
    const next = nextStatusAction(row.status)
    await adminContentApi.setPageStatus(row._id, next.status)
    refresh()
    toast.show(`${row.title} ${next.status === 'published' ? 'published' : 'moved to draft'}`)
  }

  const columns = [
    {
      key: 'title',
      header: 'Page',
      render: (row) => (
        <button type="button" onClick={() => open(row)} className="text-left">
          <span className="block font-medium hover:underline">{row.title}</span>
          <span className="block text-xs text-muted">/pages/{row.slug}</span>
        </button>
      ),
    },
    {
      key: 'placement',
      header: 'Footer',
      render: (row) => <span className="text-sm text-ink-soft">{{ help: 'Help', policy: 'Policies', guide: 'Brand guides', hidden: '—' }[row.placement]}</span>,
    },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'updated', header: 'Updated', render: (row) => <span className="text-xs text-muted">{formatDateTime(row.updatedAt)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" to={`/pages/${row.slug}`} target="_blank" rel="noreferrer">
            View <span className="sr-only">{row.title}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => changeStatus(row)}>
            {nextStatusAction(row.status).label} <span className="sr-only">{row.title}</span>
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Pages"
        description="About, guides and policies. Published pages marked for the footer are linked there."
        actions={<Button onClick={() => setEditing('new')}>New page</Button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search pages" placeholder="Title or address" />
        <FilterSelect label="Status" value={params.status} onChange={(value) => list.setFilter('status', value)} options={STATUS_OPTIONS} />
      </div>
      <DataTable
        caption="Pages"
        columns={columns}
        rows={pages.data?.data}
        isLoading={pages.isLoading}
        error={pages.error}
        onRetry={pages.refetch}
        empty={{ title: 'No pages yet', action: <Button onClick={() => setEditing('new')}>New page</Button> }}
      />
      <Modal open={Boolean(editing)} size="lg" title={editing === 'new' ? 'New page' : `Edit ${editing?.title ?? ''}`} onClose={() => setEditing(null)}>
        {editing ? (
          <PageForm
            page={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(data) => {
              setEditing(null)
              refresh()
              toast.show(`${data.title} saved`)
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}

/* ---------- Blog ---------- */

function PostForm({ post, onSaved, onCancel }) {
  const [followTitle, setFollowTitle] = useState(!post)
  const form = useForm({
    title: post?.title ?? '',
    slug: post?.slug ?? '',
    excerpt: post?.excerpt ?? '',
    seoDescription: post?.seoDescription ?? '',
    publishedAt: toLocalInput(post?.publishedAt),
    body: post?.body ?? '',
    coverImage: post?.coverImage ? [post.coverImage] : [],
    tags: (post?.tags ?? []).join(', '),
    authorName: post?.authorName ?? '',
    status: post?.status ?? 'draft',
  })
  const { values, set, text } = form

  const validate = (v) => {
    const errors = {}
    if (!v.title.trim()) errors.title = 'Enter a title'
    if (!SLUG.test(v.slug)) errors.slug = 'Use lowercase letters, numbers and hyphens'
    if (!v.body.trim()) errors.body = 'Write the post'
    const tags = v.tags.split(',').map((tag) => tag.trim()).filter(Boolean)
    if (tags.length > 8) errors.tags = 'Up to 8 tags'
    else if (tags.some((tag) => !/^[A-Za-z0-9][A-Za-z0-9 -]{0,29}$/.test(tag))) errors.tags = 'Tags are words of up to 30 letters or numbers'
    return errors
  }

  const save = async (v) => {
    const payload = {
      title: v.title.trim(),
      slug: v.slug,
      excerpt: v.excerpt.trim(),
      seoDescription: v.seoDescription.trim(),
      body: v.body,
      // Empty: published now (or kept as it was). A future date schedules the post.
      ...(v.publishedAt ? { publishedAt: new Date(v.publishedAt).toISOString() } : {}),
      coverImage: v.coverImage[0] ?? null,
      tags: v.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      status: v.status,
      ...(v.authorName.trim() ? { authorName: v.authorName.trim() } : {}),
    }
    const { data } = post ? await adminContentApi.updatePost(post._id, payload) : await adminContentApi.createPost(payload)
    onSaved(data)
  }

  return (
    <form onSubmit={form.submit(validate, save)} noValidate className="space-y-5">
      <FormError message={form.formError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="postTitle"
          label="Title"
          maxLength={140}
          {...text('title')}
          onChange={(event) => {
            set('title', event.target.value)
            if (followTitle) set('slug', slugify(event.target.value))
          }}
          data-autofocus
        />
        <TextField
          id="postSlug"
          label="Address"
          hint={`/blog/${values.slug || 'your-post'}`}
          {...text('slug')}
          onChange={(event) => {
            setFollowTitle(false)
            set('slug', event.target.value)
          }}
        />
      </div>
      <TextAreaField id="postExcerpt" label="Excerpt (optional)" rows={2} maxLength={300} hint="Shown on the journal list" {...text('excerpt')} />
      <ImageUploader label="Cover image (optional)" value={values.coverImage} onChange={(images) => set('coverImage', images)} max={1} />
      <BodyEditor id="postBody" label="Post" value={values.body} onChange={(value) => set('body', value)} error={form.errors.body} maxLength={30000} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField id="postTags" label="Tags (optional)" placeholder="fitting, leather" hint="Separate with commas" {...text('tags')} />
        <TextField id="postAuthor" label="Author (optional)" placeholder="Your name" {...text('authorName')} />
        <SelectField id="postStatus" label="Status" value={values.status} onChange={(event) => set('status', event.target.value)} options={STATUS_OPTIONS} />
      </div>
      <TextField
        id="postPublishedAt"
        label="Publish on (optional)"
        type="datetime-local"
        hint={values.status === 'published' && values.publishedAt && new Date(values.publishedAt) > new Date() ? 'Scheduled: it appears on this date' : 'Set a future date to schedule a published post'}
        {...text('publishedAt')}
      />
      <SearchFields idPrefix="post" values={values} set={set} text={text} />
      <FormButtons onCancel={onCancel} saving={form.saving} label={post ? 'Save post' : 'Create post'} />
    </form>
  )
}

export function BlogAdminPage() {
  useDocumentTitle('Blog · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [editing, setEditing] = useState(null)
  const params = { status: list.get('status'), search: list.get('search'), page: list.page, limit: 20 }
  const posts = useQuery({ queryKey: ['admin', 'posts', params], queryFn: () => adminContentApi.posts(params), placeholderData: keepPreviousData })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'posts'] })
    queryClient.invalidateQueries({ queryKey: ['blog'] })
  }
  const open = async (row) => setEditing((await adminContentApi.post(row._id)).data)
  const changeStatus = async (row) => {
    const next = nextStatusAction(row.status)
    await adminContentApi.setPostStatus(row._id, next.status)
    refresh()
    toast.show(`${row.title} ${next.status === 'published' ? 'published' : 'moved to draft'}`)
  }

  const columns = [
    {
      key: 'title',
      header: 'Post',
      render: (row) => (
        <button type="button" onClick={() => open(row)} className="text-left">
          <span className="block font-medium hover:underline">{row.title}</span>
          <span className="block text-xs text-muted">
            {row.readingMinutes} min read{row.tags?.length ? ` · ${row.tags.join(', ')}` : ''}
          </span>
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={row.status} />
          {row.scheduled ? <Badge tone="info">Scheduled {formatDateTime(row.publishedAt)}</Badge> : null}
        </span>
      ),
    },
    {
      key: 'published',
      header: 'Published',
      render: (row) => <span className="text-xs text-muted">{row.publishedAt ? formatDateTime(row.publishedAt) : '—'}</span>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" to={`/blog/${row.slug}`} target="_blank" rel="noreferrer">
            View <span className="sr-only">{row.title}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => changeStatus(row)}>
            {nextStatusAction(row.status).label} <span className="sr-only">{row.title}</span>
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader title="Blog" description="Guides and stories for the journal." actions={<Button onClick={() => setEditing('new')}>New post</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search posts" placeholder="Title or excerpt" />
        <FilterSelect label="Status" value={params.status} onChange={(value) => list.setFilter('status', value)} options={STATUS_OPTIONS} />
      </div>
      <DataTable
        caption="Blog posts"
        columns={columns}
        rows={posts.data?.data}
        isLoading={posts.isLoading}
        error={posts.error}
        onRetry={posts.refetch}
        meta={posts.data?.meta}
        onPageChange={list.setPage}
        empty={{ title: 'No posts yet', action: <Button onClick={() => setEditing('new')}>New post</Button> }}
      />
      <Modal open={Boolean(editing)} size="lg" title={editing === 'new' ? 'New post' : `Edit ${editing?.title ?? ''}`} onClose={() => setEditing(null)}>
        {editing ? (
          <PostForm
            post={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(data) => {
              setEditing(null)
              refresh()
              toast.show(`${data.title} saved`)
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}

/* ---------- FAQ ---------- */

/** An answer as one line of plain text: no image lines, link targets or format marks. */
const plainPreview = (text = '') =>
  text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:#+|[-*]|\d+\.)\s+/gm, '')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

function FaqForm({ faq, onSaved, onCancel }) {
  const form = useForm({
    question: faq?.question ?? '',
    answer: faq?.answer ?? '',
    category: faq?.category ?? FAQ_CATEGORIES[0],
    sortOrder: String(faq?.sortOrder ?? 0),
    isActive: faq?.isActive ?? true,
  })
  const { values, set, text } = form

  const validate = (v) => {
    const errors = {}
    if (v.question.trim().length < 5) errors.question = 'Write the question'
    if (v.answer.trim().length < 2) errors.answer = 'Write the answer'
    return errors
  }

  const save = async (v) => {
    const payload = { ...v, question: v.question.trim(), answer: v.answer.trim(), sortOrder: Number(v.sortOrder) || 0 }
    const { data } = faq ? await adminContentApi.updateFaq(faq._id, payload) : await adminContentApi.createFaq(payload)
    onSaved(data)
  }

  return (
    <form onSubmit={form.submit(validate, save)} noValidate className="space-y-5">
      <FormError message={form.formError} />
      <TextField id="faqQuestion" label="Question" maxLength={200} {...text('question')} data-autofocus />
      <BodyEditor id="faqAnswer" label="Answer" value={values.answer} onChange={(value) => set('answer', value)} error={form.errors.answer} rows={6} maxLength={3000} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="faqCategory"
          label="Category"
          value={values.category}
          onChange={(event) => set('category', event.target.value)}
          options={FAQ_CATEGORIES.map((category) => ({ value: category, label: category }))}
        />
        <TextField id="faqOrder" label="Order in its category" inputMode="numeric" {...text('sortOrder')} />
      </div>
      <ToggleField id="faqActive" label="Shown on the FAQ page" checked={values.isActive} onChange={(checked) => set('isActive', checked)} />
      <FormButtons onCancel={onCancel} saving={form.saving} label={faq ? 'Save question' : 'Add question'} />
    </form>
  )
}

export function FaqAdminPage() {
  useDocumentTitle('FAQ · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState(null)
  const faqs = useQuery({ queryKey: ['admin', 'faqs'], queryFn: () => adminContentApi.faqs() })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'faqs'] })
    queryClient.invalidateQueries({ queryKey: ['faqs'] })
  }

  const columns = [
    {
      key: 'question',
      header: 'Question',
      render: (row) => (
        <button type="button" onClick={() => setEditing(row)} className="text-left">
          <span className="block font-medium hover:underline">{row.question}</span>
          <span className="block max-w-xl truncate text-xs text-muted">{plainPreview(row.answer)}</span>
        </button>
      ),
    },
    { key: 'category', header: 'Category', render: (row) => <span className="whitespace-nowrap text-sm text-ink-soft">{row.category}</span> },
    { key: 'order', header: 'Order', align: 'right', render: (row) => row.sortOrder },
    {
      key: 'shown',
      header: 'Shown',
      render: (row) => (
        <ToggleField
          id={`faq-${row._id}`}
          label={<span className="sr-only">Show “{row.question}”</span>}
          checked={row.isActive}
          onChange={async (checked) => {
            await adminContentApi.setFaqStatus(row._id, checked)
            refresh()
            toast.show(checked ? 'Question shown' : 'Question hidden')
          }}
        />
      ),
    },
  ]

  return (
    <div>
      <PageHeader title="FAQ" description="Questions on the FAQ page, grouped by category." actions={<Button onClick={() => setEditing('new')}>New question</Button>} />
      <DataTable
        caption="Questions"
        columns={columns}
        rows={faqs.data?.data}
        isLoading={faqs.isLoading}
        error={faqs.error}
        onRetry={faqs.refetch}
        empty={{ title: 'No questions yet', action: <Button onClick={() => setEditing('new')}>New question</Button> }}
      />
      <Modal open={Boolean(editing)} size="lg" title={editing === 'new' ? 'New question' : 'Edit question'} onClose={() => setEditing(null)}>
        {editing ? (
          <FaqForm
            faq={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              refresh()
              toast.show('Question saved')
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}
