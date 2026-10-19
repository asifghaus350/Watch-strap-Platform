import { expect, test } from '@playwright/test'

import { PRODUCT, expectNoSidewaysScroll, watchErrors } from '../support/helpers.js'

// At phone width (390px) no page may scroll sideways (CLAUDE.md rule).
const PAGES = [
  '/',
  '/shop',
  PRODUCT,
  '/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm',
  '/find-my-strap?brand=apple&series=series-9&model=series-9&size=45mm',
  '/sets',
  '/lug-width-guide',
  '/watches',
  '/reborn',
  '/reborn/watches',
  '/reborn/new',
  '/reborn/vintage',
  '/reborn/watch/titan-neo-splash-blue',
  '/faq',
  '/blog',
  '/cart',
  '/checkout',
  '/track-order',
  '/login',
]

test.describe('phone width', () => {
  for (const path of PAGES) {
    test(`${path} fits the screen`, async ({ page }) => {
      const errors = watchErrors(page)
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('main')).toBeVisible()
      await expectNoSidewaysScroll(page)
      expect(errors).toEqual([])
    })
  }

  test('the menu holds Track order and Wishlist', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await expect(page.getByRole('link', { name: 'Track order' }).last()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Wishlist' }).last()).toBeVisible()
  })
})
