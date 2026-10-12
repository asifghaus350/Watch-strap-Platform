import { useState } from 'react'

import { adminExportApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Button } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { saveBlob } from '../download'

/**
 * Downloads one of the admin CSV exports with the screen's current filters.
 * `kind`: customers | inventory | subscribers | promotion-usage.
 */
export default function DownloadCsvButton({ kind, params, label = 'Download CSV', size = 'sm', onDone }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const download = async () => {
    setBusy(true)
    try {
      const { blob, filename, rows } = await adminExportApi.download(kind, params)
      saveBlob(blob, filename)
      toast.show(`Downloaded ${filename} (${rows === 1 ? '1 row' : `${rows} rows`})`)
      onDone?.()
    } catch (error) {
      toast.show(error.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button variant="outline" size={size} onClick={download} loading={busy}>
      {busy ? null : <Icon name="archive" className="size-4" />}
      {label}
    </Button>
  )
}
