import { expect } from '@playwright/test'

import { API_PORT } from './env.js'

export const API = `http://localhost:${API_PORT}/api`

/** Seeded demo accounts (backend/seed/data/catalog.js). */
export const ACCOUNTS = {
  admin: ['admin@watchstrap.local', 'Admin@12345'],
  ops: ['ops@watchstrap.local', 'Staff@12345'],
  support: ['support@watchstrap.local', 'Staff@12345'],
  asha: ['asha@example.com', 'Customer@123'],
  rahul: ['rahul@example.com', 'Customer@123'],
}

export const PRODUCT = '/products/heritage-full-grain-leather'

export async function signIn(page, who) {
  const [email, password] = ACCOUNTS[who]
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

export async function addToCart(page, path = PRODUCT) {
  await page.goto(path)
  const add = page.getByRole('button', { name: /Add to cart/ }).first()
  await expect(add).toBeEnabled()
  await add.click()
  await expect(page.getByRole('link', { name: /^Cart, \d+ items?$/ })).toBeVisible()
}

/** The guest checkout's contact and delivery fields. */
export async function fillGuestDetails(page, { email = 'meera@example.com' } = {}) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Full name').fill('Meera Iyer')
  await page.getByRole('textbox', { name: 'Mobile number' }).fill('98450 12345')
  await page.getByLabel('House number and street').fill('4 Lake View Road')
  await page.getByLabel('City').fill('Chennai')
  await page.getByLabel('State').selectOption('Tamil Nadu')
  await page.getByLabel('PIN code').fill('600017')
}

/** No sideways scrolling: the page is no wider than the screen. */
export async function expectNoSidewaysScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `page is ${overflow}px wider than the screen`).toBeLessThanOrEqual(0)
}

/** Fails the test on uncaught page errors (collect with watchErrors first). */
export function watchErrors(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}
