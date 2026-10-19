import { expect, test } from '@playwright/test'

import { fillGuestDetails, signIn, watchErrors } from '../support/helpers.js'

/**
 * Watch Reborn (M11) journeys: filtering and buying a new watch above the
 * cash-on-delivery limit, one vintage piece and two shoppers, and shipping
 * a watch with its serial number and GST invoice.
 */
test.describe('Watch Reborn', () => {
  test('a guest filters new watches, and pays online for one above the cash-on-delivery limit', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/reborn/new')
    const filters = page.getByRole('complementary', { name: 'Filters' })
    const count = page.locator('p[aria-live="polite"]').first()
    await expect(count).toHaveText('30 watches')

    // Filters follow the address (a transition), so click and wait for the tick.
    await filters.getByRole('checkbox', { name: /^Titan/ }).click()
    await expect(filters.getByRole('checkbox', { name: /^Titan/ })).toBeChecked()
    await expect(page).toHaveURL(/brand=titan/)
    await expect(count).toHaveText('6 watches')
    await filters.getByRole('checkbox', { name: /^₹10,000 to ₹20,000/ }).click()
    await expect(page).toHaveURL(/price=10000-20000/)
    await expect(count).toHaveText(/^[1-6] watch(es)?$/)

    await page.getByRole('link', { name: 'Titan Skeletal Automatic' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Titan Skeletal Automatic' })).toBeVisible()
    await page.getByRole('button', { name: 'Buy now' }).click()
    await expect(page).toHaveURL(/\/checkout$/)

    // Above ₹15,000: cash on delivery is off, with the reason.
    const cod = page.getByRole('radio', { name: /Cash on delivery/ })
    await expect(cod).toBeDisabled()
    await expect(page.getByText(/Available on orders up to ₹15,000/)).toBeVisible()
    await fillGuestDetails(page, { email: 'automatic.buyer@example.com' })
    await page.getByRole('button', { name: /Continue to payment/ }).click()
    await expect(page).toHaveURL(/\/checkout\/pay\//)
    await page.getByRole('button', { name: /^Pay ₹/ }).click()
    await expect(page.getByText('Thank you, your order is placed')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('one vintage piece, two shoppers: the first holds it, the second sees it reserved, then sold', async ({ page, browser }) => {
    const errors = watchErrors(page)
    await signIn(page, 'asha')
    await page.goto('/reborn/watch/1970s-hmt-janata-hand-wound')
    await page.getByRole('button', { name: 'Buy now' }).click()
    await expect(page.getByText(/1970s HMT Janata Hand-Wound is held for you for 15 minutes/)).toBeVisible()

    const other = await (await browser.newContext()).newPage()
    await other.goto('/reborn/vintage')
    const card = other.getByRole('link', { name: '1970s HMT Janata Hand-Wound' }).locator('xpath=ancestor::article')
    await expect(card).toContainText('Reserved')
    await other.goto('/reborn/watch/1970s-hmt-janata-hand-wound')
    await expect(other.getByText(/Another shopper is checking out with this one-of-a-kind piece/)).toBeVisible()
    await expect(other.getByRole('button', { name: 'Buy now' })).toHaveCount(0)

    await page.getByRole('button', { name: /^Place order/ }).click()
    await expect(page.getByText('Thank you, your order is placed')).toBeVisible()

    await other.reload()
    await expect(other.getByText(/^Sold on/)).toBeVisible()
    await other.close()
    expect(errors).toEqual([])
  })

  test('operations ships a watch only with its serial number, and the customer downloads the GST invoice', async ({ page, browser }) => {
    await signIn(page, 'rahul')
    await page.goto('/reborn/watch/casio-vintage-a168-silver')
    await page.getByRole('button', { name: 'Buy now' }).click()
    await page.getByRole('button', { name: /^Place order/ }).click()
    await expect(page.getByText('Thank you, your order is placed')).toBeVisible()
    const orderPath = new URL(page.url()).pathname
    const orderId = orderPath.split('/').pop()

    const ops = await (await browser.newContext({ acceptDownloads: true })).newPage()
    await signIn(ops, 'ops')
    await ops.goto(`/admin/orders/${orderId}`)
    await ops.getByRole('button', { name: 'Confirm order' }).click()
    await ops.getByRole('button', { name: 'Start packing' }).click()
    await expect(ops.getByText('Needed before this order can ship.')).toBeVisible()
    await ops.getByRole('button', { name: 'Mark as shipped' }).click()
    await expect(ops.getByText(/Add the serial number of each watch before shipping: Casio Vintage A168 Silver/).first()).toBeVisible()

    await ops.getByLabel('Casio Vintage A168 Silver').fill('ca168-e2e-001')
    await ops.getByRole('button', { name: 'Save serial numbers' }).click()
    await expect(ops.getByText('Serial CA168-E2E-001').first()).toBeVisible()
    await ops.getByRole('button', { name: 'Mark as shipped' }).click()
    await expect(ops.getByRole('button', { name: 'Mark as delivered' })).toBeVisible()

    const staffDownload = ops.waitForEvent('download')
    await ops.getByRole('button', { name: 'Issue and download invoice' }).click()
    expect((await staffDownload).suggestedFilename()).toMatch(/^WSC-\d{2}-\d{2}-\d{5}\.pdf$/)
    await ops.close()

    // The customer: serial number on the order, and the same invoice.
    await page.goto(orderPath)
    await expect(page.getByText('Serial CA168-E2E-001')).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: /Download GST invoice \(WSC\// }).click()
    const pdf = await download
    expect(pdf.suggestedFilename()).toMatch(/^WSC-\d{2}-\d{2}-\d{5}\.pdf$/)
  })
})
