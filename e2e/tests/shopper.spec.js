import { expect, test } from '@playwright/test'

import { addToCart, fillGuestDetails, signIn, watchErrors } from '../support/helpers.js'

test.describe('shopping journeys', () => {
  test('a guest finds a strap for their watch, orders it cash on delivery and tracks it', async ({ page, browser }) => {
    const errors = watchErrors(page)

    // Find My Strap: the Seiko Presage Cocktail Time (20mm lugs).
    await page.goto('/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm')
    const results = page.locator('main a[href^="/products/"]')
    await expect(results.first()).toBeVisible()
    await results.first().click()
    await expect(page).toHaveURL(/\/products\//)

    const add = page.getByRole('button', { name: /Add to cart/ }).first()
    await add.click()
    await expect(page.getByRole('link', { name: /^Cart, 1 item$/ })).toBeVisible()

    await page.goto('/cart')
    await page.getByRole('link', { name: 'Check out as a guest' }).click()
    await expect(page.getByText(/You are checking out as a guest/)).toBeVisible()
    await fillGuestDetails(page)
    await page.getByRole('button', { name: /^Place order/ }).click()

    await expect(page.getByText('Thank you, your order is placed')).toBeVisible()
    const orderNumber = (await page.getByRole('heading', { name: /^Order WS-/ }).innerText()).replace('Order ', '')
    await expect(page.getByRole('link', { name: 'Cart' })).toBeVisible() // the guest cart is empty again

    // Another device: Track order by number and mobile number.
    const other = await browser.newPage()
    await other.goto('/track-order')
    await other.getByLabel('Order number').fill(orderNumber)
    await other.getByLabel('Email or mobile number').fill('+91 98450 12345')
    await other.getByRole('button', { name: 'Track' }).click()
    await expect(other.getByRole('heading', { name: `Order ${orderNumber}` })).toBeVisible()
    await expect(other.getByText(/delivering to Chennai, Tamil Nadu/)).toBeVisible()
    await other.close()

    expect(errors).toEqual([])
  })

  test('a guest buys a new watch and a strap that fits it in one order (M11)', async ({ page }) => {
    const errors = watchErrors(page)

    // Watch Reborn: a Titan from the New listing.
    await page.goto('/reborn/new?brand=titan')
    await page.getByRole('link', { name: 'Titan Neo Splash Blue' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Titan Neo Splash Blue' })).toBeVisible()
    await page.getByRole('button', { name: 'Add to cart' }).click()
    await expect(page.getByRole('link', { name: /^Cart, 1 item$/ })).toBeVisible()

    // A strap that fits it (22mm), with the fitting width already chosen.
    const straps = page.getByRole('region', { name: 'Straps that fit this watch' })
    await straps.locator('article h3 a').first().click()
    await expect(page).toHaveURL(/\/products\/.+\?variant=/)
    await expect(page.getByRole('button', { name: '22mm', pressed: true })).toBeVisible()
    await page.getByRole('button', { name: /Add to cart/ }).first().click()
    await expect(page.getByRole('link', { name: /^Cart, 2 items$/ })).toBeVisible()

    await page.goto('/cart')
    await expect(page.getByText('Blue dial')).toBeVisible()
    await page.getByRole('link', { name: 'Check out as a guest' }).click()
    await fillGuestDetails(page, { email: 'watch.buyer@example.com' })
    await page.getByRole('button', { name: /^Place order/ }).click()

    await expect(page.getByText('Thank you, your order is placed')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Titan Neo Splash Blue' })).toHaveAttribute('href', '/reborn/watch/titan-neo-splash-blue')
    expect(errors).toEqual([])
  })

  test('a customer pays online and sees the order confirmed', async ({ page }) => {
    const errors = watchErrors(page)
    await signIn(page, 'asha')
    await addToCart(page)

    await page.goto('/checkout')
    await page.getByRole('radio', { name: /Pay online/ }).check()
    await page.getByRole('button', { name: /Continue to payment/ }).click()
    await expect(page).toHaveURL(/\/checkout\/pay\//)
    await page.getByRole('button', { name: /^Pay ₹/ }).click()

    await expect(page.getByText('Thank you, your order is placed')).toBeVisible()
    await expect(page.getByText(/We have received your payment/)).toBeVisible()
    await expect(page.getByText('Confirmed', { exact: true }).first()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('search corrects a typo and finds straps in any word order', async ({ page }) => {
    await page.goto('/')
    const box = page.getByRole('combobox', { name: 'Search straps' }).first()
    await box.fill('lether')
    await expect(page.getByRole('option', { name: /Did you mean “leather”\?/ })).toBeVisible()

    await page.goto('/shop?search=lether')
    await expect(page.getByRole('heading', { name: 'Results for “leather”' })).toBeVisible()
    await expect(page.getByText(/No straps match “lether”/)).toBeVisible()

    await page.goto('/shop?search=leather%20heritage')
    await expect(page.locator('main a[href="/products/heritage-full-grain-leather"]').first()).toBeVisible()
  })
})
