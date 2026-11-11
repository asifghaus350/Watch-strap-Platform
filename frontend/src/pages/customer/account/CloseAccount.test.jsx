import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi, settingsApi } from '../../../api/endpoints'
import { ApiError } from '../../../api/client'
import { useAuth } from '../../../context/AuthContext'
import { envelope, renderWithProviders } from '../../../test/render'
import ProfilePage from './ProfilePage'

vi.mock('../../../api/endpoints', () => ({
  authApi: { profile: vi.fn(), logout: vi.fn(), deleteAccount: vi.fn(), updateProfile: vi.fn() },
  cartApi: { get: vi.fn(), preview: vi.fn(), merge: vi.fn() },
  settingsApi: { get: vi.fn() },
}))

// The profile page lives inside the signed-in account area.
function SignedInProfile() {
  const { user } = useAuth()
  return user ? <ProfilePage /> : null
}

const signIn = (user) => {
  localStorage.setItem('ws_token', 'jwt')
  authApi.profile.mockReturnValue(envelope({ user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer', hasPassword: true, ...user } }))
}

beforeEach(() => {
  vi.clearAllMocks()
  settingsApi.get.mockReturnValue(envelope({ storeName: 'Watch Strap Co.', announcement: { isVisible: false, messages: [] }, social: {}, homepageSections: [] }))
})
afterEach(() => localStorage.clear())

describe('closing the account (customer item 7)', () => {
  it('asks for DELETE and the password, then signs out and goes home', async () => {
    const user = userEvent.setup()
    signIn()
    authApi.deleteAccount
      .mockRejectedValueOnce(new ApiError('The password is not right', 400, { password: 'The password is not right' }))
      .mockResolvedValueOnce({ success: true, data: { keptOrders: 2 } })
    renderWithProviders(<SignedInProfile />, { url: '/account/profile' })

    await user.click(await screen.findByRole('button', { name: 'Close my account' }))
    const dialog = await screen.findByRole('dialog', { name: 'Close your account?' })
    await user.type(within(dialog).getByLabelText('Your password'), 'wrong-one')
    await user.click(within(dialog).getByRole('button', { name: 'Close my account' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Type DELETE to confirm')
    expect(authApi.deleteAccount).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'delete')
    await user.click(within(dialog).getByRole('button', { name: 'Close my account' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The password is not right')

    await user.clear(within(dialog).getByLabelText('Your password'))
    await user.type(within(dialog).getByLabelText('Your password'), 'Customer@123')
    await user.click(within(dialog).getByRole('button', { name: 'Close my account' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
    expect(authApi.deleteAccount).toHaveBeenLastCalledWith('Customer@123')
    expect(localStorage.getItem('ws_token')).toBeNull()
  })

  it('needs no password for a mobile-only account, and is not offered to staff', async () => {
    const user = userEvent.setup()
    signIn({ email: undefined, phone: '9876543210', hasPassword: false })
    authApi.deleteAccount.mockResolvedValue({ success: true, data: { keptOrders: 0 } })
    const { unmount } = renderWithProviders(<SignedInProfile />, { url: '/account/profile' })

    await user.click(await screen.findByRole('button', { name: 'Close my account' }))
    const dialog = await screen.findByRole('dialog', { name: 'Close your account?' })
    expect(within(dialog).queryByLabelText('Your password')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'DELETE')
    await user.click(within(dialog).getByRole('button', { name: 'Close my account' }))
    await waitFor(() => expect(authApi.deleteAccount).toHaveBeenCalledWith(undefined))
    unmount()

    signIn({ role: 'support' })
    renderWithProviders(<SignedInProfile />, { url: '/account/profile' })
    expect(await screen.findByRole('button', { name: 'Sign out of all devices' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close my account' })).not.toBeInTheDocument()
  })
})

describe('cart reminder emails in the profile (E50)', () => {
  it('turns them off and on', async () => {
    const user = userEvent.setup()
    signIn()
    authApi.updateProfile.mockResolvedValue({ success: true, data: { user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer', cartReminders: false } } })
    renderWithProviders(<SignedInProfile />, { url: '/account/profile' })

    const box = await screen.findByRole('checkbox', { name: 'Email me about items left in my cart' })
    expect(box).toBeChecked()
    await user.click(box)
    await waitFor(() => expect(authApi.updateProfile).toHaveBeenCalledWith({ cartReminders: false }))
    expect(await screen.findByText('Cart reminder emails are off')).toBeInTheDocument()
  })
})

describe('mobile number in the profile', () => {
  it('lets an email account add its number, cleaned up, and checks it first', async () => {
    const user = userEvent.setup()
    signIn()
    authApi.updateProfile.mockResolvedValue({ success: true, data: { user: { _id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer', phone: '9845012345', phoneVerifiedAt: null } } })
    renderWithProviders(<SignedInProfile />, { url: '/account/profile' })

    const field = await screen.findByLabelText('Mobile number')
    await user.type(field, '12345')
    await user.click(screen.getByRole('button', { name: 'Save details' }))
    expect(await screen.findByText('Enter a valid 10-digit mobile number')).toBeInTheDocument()
    expect(authApi.updateProfile).not.toHaveBeenCalled()

    await user.clear(field)
    await user.type(field, '+91 98450-12345')
    await user.click(screen.getByRole('button', { name: 'Save details' }))
    await waitFor(() => expect(authApi.updateProfile).toHaveBeenCalledWith({ phone: '9845012345' }))
  })

  it('shows the sign-in number of a phone-only account without a field to change it', async () => {
    signIn({ email: undefined, phone: '9845012345', phoneVerifiedAt: '2026-11-01' })
    renderWithProviders(<SignedInProfile />, { url: '/account/profile' })
    expect(await screen.findByText('+91 98450 12345')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Mobile number' })).not.toBeInTheDocument()
  })
})
