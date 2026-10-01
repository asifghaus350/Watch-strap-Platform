/**
 * Turns the ticked boxes of the watch picker into mapping targets.
 *
 * Keys: "brand" · "series:<seriesId>" · "model:<seriesId>:<modelId>" ·
 * "size:<seriesId>:<modelId>:<sizeId>". A ticked level covers everything
 * under it, so its children are not sent as separate mappings.
 */
export const targetsFrom = (selected) => {
  if (selected.has('brand')) return [{}]

  const keys = [...selected]
  const seriesIds = new Set(keys.filter((key) => key.startsWith('series:')).map((key) => key.split(':')[1]))
  const modelKeys = new Set(keys.filter((key) => key.startsWith('model:')).map((key) => key.split(':').slice(1).join(':')))
  const targets = [...seriesIds].map((id) => ({ watchSeriesId: id }))

  for (const key of keys) {
    const [kind, seriesId, modelId, sizeId] = key.split(':')
    if (seriesIds.has(seriesId)) continue
    if (kind === 'model') targets.push({ watchSeriesId: seriesId, watchModelId: modelId })
    if (kind === 'size' && !modelKeys.has(`${seriesId}:${modelId}`)) {
      targets.push({ watchSeriesId: seriesId, watchModelId: modelId, watchSizeId: sizeId })
    }
  }

  return targets
}
