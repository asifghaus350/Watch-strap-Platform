import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { adminCatalogApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { SelectField, TextAreaField, TextField, ToggleField } from '../components/fields'
import ImageUploader from '../components/ImageUploader'
import PageHeader, { Panel, StatusPill } from '../components/PageHeader'
import VariantsPanel from '../components/VariantsPanel'
import { slugify } from '../format'
import { useCatalogList } from '../hooks/useCatalogLists'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const idOf = (value) => (value && typeof value === 'object' ? value._id : value)

const toForm = (product) => {
  const categories = product?.categoryIds || []
  return {
    name: product?.name ?? '',
    slug: product?.slug ?? '',
    shortDescription: product?.shortDescription ?? '',
    description: product?.description ?? '',
    strapTypeId: idOf(categories.find((category) => category.type === 'strapType')) ?? '',
    deviceIds: categories.filter((category) => category.type === 'device').map(idOf),
    collectionIds: (product?.collectionIds || []).map(idOf),
    images: product?.images ?? [],
    careInstructions: product?.careInstructions ?? '',
    warranty: product?.warranty ?? '1 year',
    isFeatured: product?.isFeatured ?? false,
    isNewArrival: product?.isNewArrival ?? false,
    bestSellerOverride: product?.bestSellerOverride ?? false,
    isActive: product?.isActive ?? true,
  }
}

const validate = (values) => {
  const errors = {}
  if (!values.name.trim()) errors.name = 'Enter the product name'
  if (!SLUG.test(values.slug)) errors.slug = 'Use lowercase letters, numbers and hyphens'
  if (!values.description.trim()) errors.description = 'Describe the strap for the product page'
  if (!values.strapTypeId) errors.categoryIds = 'Choose the strap type'
  return errors
}

const toPayload = (values) => ({
  name: values.name.trim(),
  slug: values.slug,
  shortDescription: values.shortDescription.trim(),
  description: values.description.trim(),
  categoryIds: [values.strapTypeId, ...values.deviceIds],
  collectionIds: values.collectionIds,
  images: values.images,
  careInstructions: values.careInstructions.trim(),
  warranty: values.warranty.trim(),
  isFeatured: values.isFeatured,
  isNewArrival: values.isNewArrival,
  bestSellerOverride: values.bestSellerOverride,
  isActive: values.isActive,
})

function CheckboxGroup({ legend, options, selected, onChange, empty }) {
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])

  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      {options.length === 0 ? (
        <p className="mt-1.5 text-sm text-muted">{empty}</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {options.map((option) => (
            <label
              key={option._id}
              className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
                selected.includes(option._id) ? 'border-ink bg-paper' : 'border-line hover:border-ink/40'
              }`}
            >
              <input
                type="checkbox"
                checked={selected.includes(option._id)}
                onChange={() => toggle(option._id)}
                className="size-4 accent-ink"
              />
              {option.name}
              {option.isActive ? null : <span className="text-xs text-muted">(inactive)</span>}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  )
}

function ProductForm({ product, onSaved }) {
  const categories = useCatalogList('categories')
  const collections = useCatalogList('collections')
  const [values, setValues] = useState(() => toForm(product))
  const [followName, setFollowName] = useState(!product)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    const next = { ...values, [name]: value }
    if (name === 'name' && followName) next.slug = slugify(value)
    if (name === 'slug') setFollowName(false)
    setValues(next)
    const errorKey = name === 'strapTypeId' ? 'categoryIds' : name
    if (errors[errorKey]) setErrors({ ...errors, [errorKey]: undefined })
  }

  const text = (name) => ({ value: values[name], onChange: (event) => set(name, event.target.value), error: errors[name] })

  // Inactive choices stay listed only when the product already uses them.
  const usable = (record, chosen) => record.isActive || chosen
  const strapTypes = (categories.data || []).filter(
    (category) => category.type === 'strapType' && usable(category, category._id === values.strapTypeId)
  )
  const devices = (categories.data || []).filter(
    (category) => category.type === 'device' && usable(category, values.deviceIds.includes(category._id))
  )
  const collectionOptions = (collections.data || []).filter((collection) =>
    usable(collection, values.collectionIds.includes(collection._id))
  )

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(values)
    setErrors(found)
    if (Object.keys(found).length) {
      setFormError('Please fix the highlighted fields.')
      return
    }

    setSaving(true)
    try {
      const { data } = product
        ? await adminCatalogApi.updateProduct(product._id, toPayload(values))
        : await adminCatalogApi.createProduct(toPayload(values))
      setSaving(false)
      onSaved(data)
    } catch (error) {
      setErrors(error.fieldErrors || {})
      setFormError(error.message)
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

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem] xl:items-start">
        <div className="min-w-0 space-y-6">
          <Panel title="Basics">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="name" label="Product name" {...text('name')} />
                <TextField id="slug" label="Slug" hint="The product's web address: /products/your-slug" {...text('slug')} />
              </div>
              <TextField
                id="shortDescription"
                label="Short description (optional)"
                hint="One line under the name on listings"
                {...text('shortDescription')}
              />
              <TextAreaField id="description" label="Description" rows={6} {...text('description')} />
            </div>
          </Panel>

          <Panel title="Images">
            <ImageUploader
              label="Product images"
              hint="Optional: leave empty to use the colour photos added on the variants"
              value={values.images}
              onChange={(images) => set('images', images)}
              error={errors.images}
            />
          </Panel>

          <Panel title="Care and warranty">
            <div className="space-y-4">
              <TextAreaField id="careInstructions" label="Care instructions (optional)" rows={3} {...text('careInstructions')} />
              <TextField id="warranty" label="Warranty (optional)" placeholder="1 year" {...text('warranty')} />
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Status">
            <ToggleField
              id="isActive"
              label="Active"
              description={values.isActive ? 'Visible in the store' : 'Hidden from the store'}
              checked={values.isActive}
              onChange={(checked) => set('isActive', checked)}
            />
          </Panel>

          <Panel title="Organisation">
            <div className="space-y-5">
              <SelectField
                id="strapTypeId"
                label="Strap type"
                placeholder="Choose…"
                options={strapTypes.map((category) => ({ value: category._id, label: category.name }))}
                value={values.strapTypeId}
                onChange={(event) => set('strapTypeId', event.target.value)}
                error={errors.categoryIds}
              />
              <CheckboxGroup
                legend="Smartwatch menus (optional)"
                options={devices}
                selected={values.deviceIds}
                onChange={(ids) => set('deviceIds', ids)}
                empty="No device categories yet."
              />
              <CheckboxGroup
                legend="Collections (optional)"
                options={collectionOptions}
                selected={values.collectionIds}
                onChange={(ids) => set('collectionIds', ids)}
                empty="No collections yet."
              />
            </div>
          </Panel>

          <Panel title="Merchandising">
            <div className="space-y-4">
              <ToggleField
                id="isFeatured"
                label="Featured"
                description="Shown first when sorting by featured"
                checked={values.isFeatured}
                onChange={(checked) => set('isFeatured', checked)}
              />
              <ToggleField
                id="isNewArrival"
                label="New arrival"
                description="Products added in the last 30 days are new automatically"
                checked={values.isNewArrival}
                onChange={(checked) => set('isNewArrival', checked)}
              />
              <ToggleField
                id="bestSellerOverride"
                label="Always a best seller"
                description="Otherwise decided by units sold"
                checked={values.bestSellerOverride}
                onChange={(checked) => set('bestSellerOverride', checked)}
              />
            </div>
          </Panel>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <Button to="/admin/products" variant="outline">
          {product ? 'Back to products' : 'Cancel'}
        </Button>
        <Button type="submit" loading={saving}>
          {product ? 'Save product' : 'Create product'}
        </Button>
      </div>
    </form>
  )
}

export default function ProductEditorPage() {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()

  const product = useQuery({
    queryKey: ['admin', 'product', id],
    queryFn: () => adminCatalogApi.product(id).then((envelope) => envelope.data),
    enabled: !isNew,
  })
  useDocumentTitle(`${isNew ? 'New product' : product.data?.name ?? 'Product'} · Admin`)

  const back = { to: '/admin/products', label: 'All products' }

  const saved = (data) => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
    queryClient.invalidateQueries({ queryKey: ['products'] })
    queryClient.invalidateQueries({ queryKey: ['product'] })
    if (isNew) {
      toast.show('Product created. Now add its variants.')
      navigate(`/admin/products/${data._id}`, { replace: true })
    } else {
      queryClient.invalidateQueries({ queryKey: ['admin', 'product', id] })
      toast.show('Product saved')
    }
  }

  if (isNew) {
    return (
      <div>
        <PageHeader back={back} title="New product" description="Add the product first; sizes, colours and prices are its variants." />
        <ProductForm onSaved={saved} />
      </div>
    )
  }

  if (product.isError) {
    return (
      <div>
        <PageHeader back={back} title="Product" />
        <ErrorState error={product.error} onRetry={product.error?.status === 404 ? undefined : product.refetch} />
      </div>
    )
  }

  if (product.isLoading) {
    return (
      <div>
        <PageHeader back={back} title="Product" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  const data = product.data

  return (
    <div>
      <PageHeader
        back={back}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {data.name}
            <StatusPill active={data.isActive} />
          </span>
        }
        actions={
          data.isActive && data.variants.some((variant) => variant.isActive) ? (
            <Link to={`/products/${data.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-2 hover:underline">
              <Icon name="external" className="size-4" />
              View in store
            </Link>
          ) : null
        }
      />

      <div className="space-y-6">
        <VariantsPanel product={data} />
        {/* Keyed by id, not updatedAt: saving a variant touches the product and
            must not wipe unsaved edits in this form. */}
        <ProductForm key={data._id} product={data} onSaved={saved} />
      </div>
    </div>
  )
}
