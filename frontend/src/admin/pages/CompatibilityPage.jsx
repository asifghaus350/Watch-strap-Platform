import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { adminCompatibilityApi, adminWatchApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import BulkMappingForm from '../components/BulkMappingForm'
import DataTable from '../components/DataTable'
import { FilterSelect } from '../components/fields'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader, { StatusPill } from '../components/PageHeader'
import { useListParams } from '../hooks/useListParams'

/** "Series 9 › All models", "Venu › Venu 3 › 45mm", "Every watch" */
const fitsText = (mapping) => {
  const parts = [mapping.watchSeriesId?.name, mapping.watchModelId?.name, mapping.watchSizeId?.label].filter(Boolean)
  if (parts.length === 0) return 'Every watch of the brand'
  if (!mapping.watchModelId) parts.push('all models')
  else if (!mapping.watchSizeId) parts.push('all sizes')
  return parts.join(' › ')
}

export default function CompatibilityPage() {
  useDocumentTitle('Compatibility · Admin')
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [adding, setAdding] = useState(false)
  const [ending, setEnding] = useState(null)

  const brands = useQuery({
    queryKey: ['admin', 'watches', 'brand', 'all'],
    queryFn: () => adminWatchApi.brands().then((envelope) => envelope.data),
  })
  // Only brands matched by mapped straps use this screen.
  const explicitBrands = (brands.data || []).filter((brand) => brand.compatibilityMode === 'explicit' && brand.isActive)
  const brandId = list.get('brand') || explicitBrands[0]?._id || ''
  const status = list.get('status') || 'true'

  const params = { watchBrandId: brandId, isActive: status === 'all' ? undefined : status, page: list.page, limit: 20 }
  const mappings = useQuery({
    queryKey: ['admin', 'mappings', params],
    queryFn: () => adminCompatibilityApi.list(params),
    enabled: Boolean(brandId),
    placeholderData: keepPreviousData,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'mappings'] })
    queryClient.invalidateQueries({ queryKey: ['strapSearch'] })
    queryClient.invalidateQueries({ queryKey: ['variantFits'] })
  }

  const setActive = async (mapping, isActive) => {
    if (isActive) await adminCompatibilityApi.update(mapping._id, { isActive: true })
    else await adminCompatibilityApi.deactivate(mapping._id)
    refresh()
    toast.show(isActive ? 'Mapping turned back on' : 'Mapping turned off')
  }

  const columns = [
    {
      key: 'strap',
      header: 'Strap',
      render: (mapping) => (
        <>
          <span className="block font-medium">{mapping.variantId?.productId?.name ?? 'Deleted strap'}</span>
          <span className="block text-xs text-muted">
            {[mapping.variantId?.sku, mapping.variantId?.optionLabel, mapping.variantId?.colorId?.name].filter(Boolean).join(' · ')}
            {mapping.variantId && !mapping.variantId.isActive ? ' · variant inactive' : ''}
          </span>
        </>
      ),
    },
    { key: 'fits', header: 'Fits', render: fitsText },
    { key: 'isActive', header: 'Status', render: (mapping) => <StatusPill active={mapping.isActive} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (mapping) =>
        mapping.isActive ? (
          <button type="button" onClick={() => setEnding(mapping)} className="text-sm text-sale underline-offset-2 hover:underline">
            Turn off <span className="sr-only">{mapping.variantId?.sku} for {fitsText(mapping)}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setActive(mapping, true).catch((error) => toast.show(error.message, { tone: 'error' }))}
            className="text-sm text-forest underline-offset-2 hover:underline"
          >
            Turn on <span className="sr-only">{mapping.variantId?.sku} for {fitsText(mapping)}</span>
          </button>
        ),
    },
  ]

  const brand = explicitBrands.find((item) => item._id === brandId)

  return (
    <div>
      <PageHeader
        title="Compatibility"
        description="Which straps fit smartwatches with their own connector, such as Apple Watch or Garmin. Traditional watches are matched by lug width and need nothing here."
        actions={
          <Button size="sm" onClick={() => setAdding(true)} disabled={explicitBrands.length === 0}>
            <Icon name="plus" className="size-4" />
            Add mappings
          </Button>
        }
      />

      {brands.isError ? (
        <ErrorState error={brands.error} onRetry={brands.refetch} />
      ) : brands.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : explicitBrands.length === 0 ? (
        <p className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">
          No active brand is matched by mapped straps. Set a brand to “By mapped straps” on the Watch models screen first.
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <FilterSelect
              label="Brand"
              value={brandId}
              onChange={(value) => list.setFilter('brand', value)}
              options={explicitBrands.slice(1).map((item) => ({ value: item._id, label: item.name }))}
              allLabel={explicitBrands[0].name}
            />
            <FilterSelect
              label="Show"
              value={status === 'true' ? '' : status}
              onChange={(value) => list.setFilter('status', value)}
              options={[
                { value: 'false', label: 'Turned off' },
                { value: 'all', label: 'All' },
              ]}
              allLabel="Active"
            />
          </div>

          <DataTable
            caption={`Strap mappings for ${brand?.name ?? 'the brand'}`}
            columns={columns}
            rows={mappings.data?.data}
            isLoading={mappings.isLoading}
            error={mappings.error}
            onRetry={mappings.refetch}
            meta={mappings.data?.meta}
            onPageChange={list.setPage}
            empty={{
              title: `No ${status === 'false' ? 'turned-off ' : ''}mappings for ${brand?.name}`,
              text: 'Add mappings to show straps for these watches in Find My Strap.',
              action: <Button onClick={() => setAdding(true)}>Add mappings</Button>,
            }}
          />
        </>
      )}

      <Modal open={adding} size="lg" title="Add strap mappings" onClose={() => setAdding(false)}>
        {adding ? (
          <BulkMappingForm
            brands={explicitBrands}
            defaultBrandId={brandId}
            onCancel={() => setAdding(false)}
            onSaved={(result) => {
              refresh()
              toast.show(
                result.skippedCount
                  ? `${result.createdCount} added, ${result.skippedCount} already existed`
                  : `${result.createdCount} mapping${result.createdCount === 1 ? '' : 's'} added`
              )
              setAdding(false)
            }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(ending)}
        title="Turn off this mapping?"
        message={ending ? `${ending.variantId?.productId?.name} (${ending.variantId?.sku}) will no longer be suggested for ${fitsText(ending)}. You can turn it back on.` : ''}
        confirmLabel="Turn off"
        onConfirm={() => setActive(ending, false)}
        onClose={() => setEnding(null)}
      />
    </div>
  )
}
