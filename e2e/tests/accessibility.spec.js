import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { PRODUCT, signIn } from '../support/helpers.js'

/**
 * Accessibility audit (C38) with axe-core: WCAG 2.1 A and AA rules. A
 * serious or critical problem fails the test; the message lists each one
 * with the elements involved.
 */
const audit = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  // E2E_AXE_REPORT=file keeps every finding with its elements, for fixing.
  if (process.env.E2E_AXE_REPORT) {
    const fs = await import('node:fs')
    for (const violation of violations) {
      for (const node of violation.nodes) {
        fs.appendFileSync(process.env.E2E_AXE_REPORT, `${JSON.stringify({ url: page.url(), id: violation.id, impact: violation.impact, target: node.target.join(' '), html: node.html.slice(0, 200), why: node.failureSummary.slice(0, 300) })}\n`)
      }
    }
  }
  return violations
    .filter((violation) => ['serious', 'critical'].includes(violation.impact))
    .map((violation) => `${violation.impact}: ${violation.id} (${violation.help}) → ${violation.nodes.slice(0, 3).map((node) => node.target.join(' ')).join(' | ')}`)
}

const STOREFRONT = [
  '/',
  '/shop',
  PRODUCT,
  '/find-my-strap?brand=seiko&series=presage&model=cocktail-time&size=40.5mm',
  '/sets',
  '/lug-width-guide',
  // Watch Reborn (M11).
  '/reborn',
  '/reborn/watches',
  '/reborn/new',
  '/reborn/vintage',
  '/reborn/brand/titan',
  '/reborn/watch/titan-neo-splash-blue',
  '/reborn/watch/1970s-hmt-janata-hand-wound',
  '/faq',
  '/blog',
  '/cart',
  '/checkout',
  '/track-order',
  '/contact',
  '/login',
  '/register',
]

test.describe('accessibility (axe)', () => {
  for (const path of STOREFRONT) {
    test(`${path}`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      expect(await audit(page)).toEqual([])
    })
  }

  test('dark mode home and product page', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    for (const path of ['/', PRODUCT, '/reborn/new']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      expect(await audit(page), path).toEqual([])
    }
  })

  test('account and admin screens', async ({ page }) => {
    await signIn(page, 'admin')
    for (const path of ['/account', '/account/orders', '/admin', '/admin/orders', '/admin/products', '/admin/customers', '/admin/newsletter']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      expect(await audit(page), path).toEqual([])
    }
  })
})
