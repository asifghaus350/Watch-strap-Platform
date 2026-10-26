import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import { adminInventoryApi, authApi } from '../api/endpoints'
import { envelope, renderWithProviders } from '../test/render'
import BulkUpdateDialog from './components/BulkUpdateDialog'
import SecurityPage from './pages/SecurityPage'

vi.mock('../api/endpoints', () => ({
  authApi: {
    profile: vi.fn(),
    logout: vi.fn(),
    twoFactorStatus: vi.fn(),
    twoFactorSetup: vi.fn(),
    twoFactorEnable: vi.fn(),
    twoFactorDisable: vi.fn(),
    twoFactorRecoveryCodes: vi.fn(),
  },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  adminInventoryApi: { bulkPreview: vi.fn(), bulkApply: vi.fn() },
}))

beforeEach(() => vi.clearAllMocks())

describe('Sign-in security (two-step sign-in)', () => {
  it('turns it on with a QR code or key and the first code, then shows the recovery codes once', async () => {
    const user = userEvent.setup()
    authApi.twoFactorStatus.mockReturnValue(envelope({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 }))
    authApi.twoFactorSetup.mockReturnValue(envelope({ secret: 'ABCD EFGH IJKL', otpauthUrl: 'otpauth://totp/Watch%20Strap%20Co.?secret=ABCDEFGHIJKL' }))
    authApi.twoFactorEnable
      .mockRejectedValueOnce(new ApiError('That code is not right. Check the time on your phone and try the newest code.', 400))
      .mockReturnValueOnce(envelope({ enabled: true, recoveryCodes: ['aaaaa-11111', 'bbbbb-22222'] }))
    renderWithProviders(<SecurityPage />)

    await user.click(await screen.findByRole('button', { name: /Turn on two-step sign-in/ }))
    expect(await screen.findByRole('img', { name: 'QR code for your authenticator app' })).toHaveAttribute('src', expect.stringMatching(/^data:image\/gif;base64,/))
    expect(screen.getByText('ABCD EFGH IJKL')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Code from the app'), '000000')
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That code is not right')

    await user.clear(screen.getByLabelText('Code from the app'))
    await user.type(screen.getByLabelText('Code from the app'), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    const codes = await screen.findByRole('list', { name: 'Recovery codes' })
    expect(within(codes).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['aaaaa-11111', 'bbbbb-22222'])
    expect(authApi.twoFactorEnable).toHaveBeenLastCalledWith('123456')
  })

  it('turns it off with the password and a code', async () => {
    const user = userEvent.setup()
    authApi.twoFactorStatus.mockReturnValue(envelope({ enabled: true, enabledAt: '2026-10-20T10:00:00.000Z', recoveryCodesLeft: 2 }))
    authApi.twoFactorDisable.mockReturnValue(envelope({ enabled: false }))
    renderWithProviders(<SecurityPage />)

    expect(await screen.findByText(/2 recovery codes left\. Make new ones before they run out\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Turn off' }))
    await user.type(screen.getByLabelText('Your password'), 'Admin@12345')
    await user.type(screen.getByLabelText('Code from the app'), '654321')
    await user.click(screen.getByRole('button', { name: 'Turn off' }))
    await waitFor(() => expect(authApi.twoFactorDisable).toHaveBeenCalledWith({ password: 'Admin@12345', code: '654321' }))
  })
})

describe('Bulk update from a CSV', () => {
  const choose = async (user, text) => {
    const file = new File([text], 'inventory.csv', { type: 'text/csv' })
    await user.upload(screen.getByLabelText('Choose the CSV file'), file)
  }

  it('previews every change and applies them', async () => {
    const user = userEvent.setup()
    const onApplied = vi.fn()
    adminInventoryApi.bulkPreview.mockReturnValue(
      envelope({
        summary: { rows: 2, changed: 1, unchanged: 1, problems: 0 },
        rows: [
          { line: 2, sku: 'CT-TAN', product: 'Classic Tan', error: null, changes: [{ field: 'price', label: 'Price', from: '₹999', to: '₹1,099' }] },
          { line: 3, sku: 'CT-BLK', product: 'Classic Tan', error: null, changes: [] },
        ],
      })
    )
    adminInventoryApi.bulkApply.mockReturnValue(envelope({ updated: 1 }, undefined, '1 variant(s) updated'))
    renderWithProviders(<BulkUpdateDialog open onClose={() => {}} onApplied={onApplied} />)

    await choose(user, 'SKU,Price (INR)\nCT-TAN,1099\nCT-BLK,\n')
    const table = await screen.findByRole('table', { name: 'What the file changes' })
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(within(table).getByText('₹1,099')).toBeInTheDocument()
    expect(screen.getByText('1 to change · 1 unchanged')).toBeInTheDocument()
    expect(adminInventoryApi.bulkPreview).toHaveBeenCalledWith('SKU,Price (INR)\nCT-TAN,1099\nCT-BLK,\n')

    await user.click(screen.getByRole('button', { name: 'Apply 1 change' }))
    await waitFor(() => expect(onApplied).toHaveBeenCalled())
    expect(adminInventoryApi.bulkApply).toHaveBeenCalledWith('SKU,Price (INR)\nCT-TAN,1099\nCT-BLK,\n')
  })

  it('shows the problems and does not let a file with problems be applied', async () => {
    const user = userEvent.setup()
    adminInventoryApi.bulkPreview.mockReturnValue(
      envelope({ summary: { rows: 1, changed: 0, unchanged: 0, problems: 1 }, rows: [{ line: 2, sku: 'NOPE', product: null, error: 'No product has this SKU', changes: [] }] })
    )
    renderWithProviders(<BulkUpdateDialog open onClose={() => {}} onApplied={() => {}} />)

    await choose(user, 'SKU,Stock\nNOPE,1\n')
    expect(await screen.findByText('No product has this SKU')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fix the problems first' })).toBeDisabled()
  })
})
