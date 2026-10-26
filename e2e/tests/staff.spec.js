import { expect, test } from '@playwright/test'

import { API, addToCart, signIn } from '../support/helpers.js'
import { E2E_ENV } from '../support/env.js'

test.describe('back office', () => {
  test('operations ships an order with the courier, the customer follows the parcel and the courier marks it delivered', async ({ page, browser }) => {
    // Rahul orders cash on delivery.
    await signIn(page, 'rahul')
    await addToCart(page)
    await page.goto('/checkout')
    await page.getByRole('button', { name: /^Place order/ }).click()
    await expect(page.getByText('Thank you, your order is placed')).toBeVisible()
    const orderPath = new URL(page.url()).pathname
    const orderId = orderPath.split('/').pop()

    // Operations staff confirm, pack and ship it.
    const ops = await (await browser.newContext()).newPage()
    await signIn(ops, 'ops')
    await ops.goto(`/admin/orders/${orderId}`)
    await ops.getByRole('button', { name: 'Confirm order' }).click()
    await ops.getByRole('button', { name: 'Start packing' }).click()
    await ops.getByLabel('Courier').first().fill('Delhivery')
    await ops.getByLabel('Tracking number (AWB)').first().fill('DLE2E12345')
    await ops.getByLabel('Tracking link (optional)').first().fill('https://www.delhivery.com/track/package/DLE2E12345')
    await ops.getByRole('button', { name: 'Mark as shipped' }).click()
    await expect(ops.getByRole('button', { name: 'Mark as delivered' })).toBeVisible()

    // Rahul sees the parcel.
    await page.goto(orderPath)
    const parcel = page.getByRole('region', { name: 'Parcel' })
    await expect(parcel).toContainText('Delhivery, tracking number DLE2E12345')
    await expect(parcel.getByRole('link', { name: 'Track your parcel' })).toHaveAttribute('href', 'https://www.delhivery.com/track/package/DLE2E12345')

    // The courier's webhook says it was delivered.
    const hook = await page.request.post(`${API}/shipping/courier-updates`, {
      headers: { 'x-api-key': E2E_ENV.SHIPROCKET_WEBHOOK_TOKEN },
      data: { awb: 'DLE2E12345', current_status: 'DELIVERED' },
    })
    expect(hook.ok()).toBeTruthy()
    await page.reload()
    await expect(page.getByText('Delivered', { exact: true }).first()).toBeVisible()
  })

  test('each staff role sees only its part of the admin panel', async ({ page }) => {
    await signIn(page, 'support')
    await page.goto('/admin')
    const nav = page.getByRole('navigation', { name: 'Admin' })
    await expect(nav.getByRole('link')).toHaveText(['Dashboard', 'Orders', 'Returns', 'Customers', 'Reviews', 'Support requests', 'Customer gallery', 'Sign-in security'])

    await page.goto('/admin/settings')
    await expect(page.getByRole('heading', { name: 'This screen is not part of your role' })).toBeVisible()
  })
})
