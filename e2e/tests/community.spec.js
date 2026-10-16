import { expect, test } from '@playwright/test'

import { API, ACCOUNTS, signIn } from '../support/helpers.js'

test.describe('community', () => {
  test('a guest follows their support request through its private link', async ({ page, request }) => {
    await page.goto('/contact')
    await page.getByLabel('Your name').fill('Kavya Menon')
    await page.getByLabel('Email', { exact: true }).fill('kavya@example.com')
    await page.getByLabel('Subject').fill('Does it fit a Seiko 5?')
    await page.getByLabel('Message').fill('Does the 20mm tan strap fit a Seiko 5 with curved lugs?')
    await page.getByRole('button', { name: /Send message/ }).click()
    await page.getByRole('link', { name: 'Follow my request' }).click()
    await expect(page).toHaveURL(/\/support\/requests\/SR-.+\?key=/)
    await expect(page.getByText('Does the 20mm tan strap fit a Seiko 5 with curved lugs?')).toBeVisible()

    // The team answers from the admin.
    const number = new URL(page.url()).pathname.split('/').pop()
    const [email, password] = ACCOUNTS.support
    const token = (await (await request.post(`${API}/auth/login`, { data: { email, password } })).json()).data.token
    const inbox = await (await request.get(`${API}/support`, { params: { search: number }, headers: { Authorization: `Bearer ${token}` } })).json()
    await request.post(`${API}/support/${inbox.data[0]._id}/replies`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { message: 'Yes: Seiko 5 lugs are 20mm, so it fits.' },
    })

    await page.reload()
    await expect(page.getByText('Yes: Seiko 5 lugs are 20mm, so it fits.')).toBeVisible()
    await page.getByLabel('Write a reply').fill('Thank you, ordering it now!')
    await page.getByRole('button', { name: 'Send reply' }).click()
    await expect(page.getByText('Thank you, ordering it now!', { exact: true })).toBeVisible()
  })

  test('the admin writes a newsletter, tries it and sends it to the subscribers', async ({ page }) => {
    await signIn(page, 'admin')
    await page.goto('/admin/newsletter')
    await page.getByRole('button', { name: 'New newsletter' }).click()
    const dialog = page.getByRole('dialog', { name: 'New newsletter' })
    await dialog.getByLabel('Subject').fill('New straps for the festive season')
    await dialog.getByRole('textbox', { name: 'Newsletter' }).fill('## Festive edit\n\nFree delivery over {freeShipping}. [See the straps](/shop)')
    await dialog.getByRole('button', { name: 'Send me a test' }).click()
    await expect(page.getByText(/Test sent to admin@watchstrap.local/)).toBeVisible()

    await dialog.getByRole('button', { name: /^Send to \d+ subscribers$/ }).click()
    await page.getByRole('button', { name: 'Send now' }).click()
    await expect(page.getByText(/^Sending to \d+ subscribers$/)).toBeVisible()
    // The emails go out in the background; the list says Sent once done.
    await expect(async () => {
      await page.reload()
      const panel = page.getByRole('heading', { name: 'Newsletters' }).locator('..').locator('..')
      await expect(panel.getByText('Sent', { exact: true }).first()).toBeVisible({ timeout: 3000 })
    }).toPass({ timeout: 30_000 })
  })
})
