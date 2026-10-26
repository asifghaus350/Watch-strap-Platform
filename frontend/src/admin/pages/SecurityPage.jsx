import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import qrcode from 'qrcode-generator'

import { authApi } from '../../api/endpoints'
import FormField from '../../components/common/FormField'
import Icon from '../../components/common/Icon'
import { Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import PageHeader, { Panel } from '../components/PageHeader'
import { saveBlob } from '../download'

/** The set-up link as a QR code the authenticator app scans (drawn in the browser). */
function QrCode({ text }) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  return <img src={qr.createDataURL(5, 2)} alt="QR code for your authenticator app" className="size-48 rounded-lg border border-line bg-white p-2" />
}

function RecoveryCodes({ codes, onDone }) {
  const toast = useToast()
  const text = `Watch Strap Co. recovery codes\nEach code signs you in once, if you lose your phone.\n\n${codes.join('\n')}\n`
  return (
    <div className="space-y-4">
      <p role="status" className="rounded-lg bg-forest-soft px-4 py-3 text-sm text-forest">
        Save these recovery codes somewhere safe (not on the same phone). Each one signs you in once if you lose your phone. They are shown only now.
      </p>
      <ul className="grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5" aria-label="Recovery codes">
        {codes.map((code) => (
          <li key={code} className="rounded-md bg-sand px-2 py-1.5 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text)
              toast.show('Recovery codes copied')
            } catch {
              toast.show('Could not copy: download them instead', { tone: 'error' })
            }
          }}
        >
          Copy
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => saveBlob(new Blob([text], { type: 'text/plain' }), 'watch-strap-recovery-codes.txt')}>
          Download .txt
        </Button>
        <Button type="button" size="sm" onClick={onDone}>
          I have saved them
        </Button>
      </div>
    </div>
  )
}

/** Turning it on: scan or type the key, then the first code confirms it. */
function SetUp({ onEnabled }) {
  const [setup, setSetup] = useState(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const start = async () => {
    setBusy(true)
    setError('')
    try {
      setSetup((await authApi.twoFactorSetup()).data)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      onEnabled((await authApi.twoFactorEnable(code.trim())).data.recoveryCodes)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (!setup) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">
          With two-step sign-in, signing in to this admin account needs your password and a 6-digit code from an app on your phone (Google Authenticator, Microsoft Authenticator or similar). A stolen password alone is then not enough.
        </p>
        {error ? <p role="alert" className="text-sm text-sale">{error}</p> : null}
        <Button onClick={start} loading={busy}>
          <Icon name="shield" className="size-4" />
          Turn on two-step sign-in
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={confirm} className="grid gap-6 md:grid-cols-[auto_1fr]">
      <QrCode text={setup.otpauthUrl} />
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
          <li>Open your authenticator app and add an account.</li>
          <li>Scan this QR code, or type the key below.</li>
          <li>Enter the 6-digit code the app shows.</li>
        </ol>
        <p className="text-sm">
          Key: <span className="select-all rounded bg-sand px-2 py-1 font-mono">{setup.secret}</span>
        </p>
        <a href={setup.otpauthUrl} className="inline-block text-sm font-medium text-forest underline underline-offset-2 md:hidden">
          On this phone? Open in your authenticator app
        </a>
        {error ? <p role="alert" className="text-sm text-sale">{error}</p> : null}
        <div className="flex max-w-sm items-end gap-2">
          <div className="flex-1">
            <FormField id="two-factor-setup-code" label="Code from the app" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} />
          </div>
          <Button type="submit" loading={busy} className="h-12">
            Confirm
          </Button>
        </div>
      </div>
    </form>
  )
}

/** On: how many recovery codes are left, new ones, or turning it off. */
function Manage({ status, onChanged, onCodes }) {
  const [action, setAction] = useState(null) // 'codes' | 'off'
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (action === 'codes') {
        onCodes((await authApi.twoFactorRecoveryCodes(code.trim())).data.recoveryCodes)
      } else {
        await authApi.twoFactorDisable({ password, code: code.trim() })
        toast.show('Two-step sign-in is off')
      }
      setAction(null)
      setCode('')
      setPassword('')
      onChanged()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-sm font-medium text-forest">
        <Icon name="check" className="size-4" />
        On since {new Date(status.enabledAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
      </p>
      <p className={`text-sm ${status.recoveryCodesLeft <= 2 ? 'text-sale' : 'text-ink-soft'}`}>
        {status.recoveryCodesLeft} recovery {status.recoveryCodesLeft === 1 ? 'code' : 'codes'} left.
        {status.recoveryCodesLeft <= 2 ? ' Make new ones before they run out.' : ''}
      </p>
      {action ? (
        <form onSubmit={submit} noValidate className="max-w-sm space-y-3">
          {action === 'off' ? (
            <FormField id="two-factor-password" label="Your password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          ) : null}
          <FormField id="two-factor-code-manage" label="Code from the app" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} />
          {error ? <p role="alert" className="text-sm text-sale">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="submit" loading={busy} variant="primary">
              {action === 'off' ? 'Turn off' : 'Make new codes'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setAction(null)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setAction('codes')}>
            New recovery codes
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAction('off')}>
            Turn off
          </Button>
        </div>
      )}
    </div>
  )
}

/** /admin/security: two-step sign-in for the signed-in staff member. */
export default function SecurityPage() {
  useDocumentTitle('Sign-in security · Admin')
  const queryClient = useQueryClient()
  const status = useQuery({ queryKey: ['admin', 'twoFactor'], queryFn: () => authApi.twoFactorStatus().then((envelope) => envelope.data) })
  const [codes, setCodes] = useState(null)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'twoFactor'] })

  return (
    <div>
      <PageHeader title="Sign-in security" description="Two-step sign-in for your own staff account." />
      <Panel title="Two-step sign-in">
        {status.isError ? (
          <ErrorState error={status.error} onRetry={status.refetch} />
        ) : status.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : codes ? (
          <RecoveryCodes
            codes={codes}
            onDone={() => {
              setCodes(null)
              refresh()
            }}
          />
        ) : status.data.enabled ? (
          <Manage status={status.data} onChanged={refresh} onCodes={setCodes} />
        ) : (
          <SetUp onEnabled={setCodes} />
        )}
      </Panel>
    </div>
  )
}
