import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.goto('/')
  await expect(page.locator('#loading')).toBeHidden()
})

test('has nothing seriously wrong for people who use assistive technology', async ({ page }) => {
  const serious = async () => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    return violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`)
  }
  expect(await serious()).toEqual([])
  await page.getByRole('button', { name: 'Character' }).click()
  expect(await serious()).toEqual([])
})

test('opens a character with the keyboard, keeps it, and goes back to Jolly', async ({ page }) => {
  await page.getByRole('button', { name: 'Character' }).focus()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('dialog')
  await expect(panel).toBeVisible()
  await page.locator('#file').setInputFiles('tests/characters/wizard.json')
  await expect(panel.getByText('Everything looks right.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()

  await page.reload()
  await expect(page.getByRole('img', { name: 'A small room where Wizard lives' })).toBeVisible()
  await page.getByRole('button', { name: 'Character' }).click()
  await page.getByRole('button', { name: 'Go back to Jolly' }).click()
  await expect(panel.getByText('Jolly is back.')).toBeVisible()
})

test('refuses a damaged file, and keeps the character it had', async ({ page }) => {
  await page.getByRole('button', { name: 'Character' }).click()
  await page.getByLabel('Paste a character file').fill('{ "skin": undefined }')
  await expect(page.locator('#result')).toContainText('It is not valid JSON.')
  await expect(page.locator('#name')).toHaveText('Jolly')
})

test('gives assistants a prompt, the directions and the checker', async ({ page, request }) => {
  await page.getByRole('button', { name: 'Character' }).click()
  await page.getByRole('button', { name: 'Copy the prompt' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('/directions.md')
  expect(prompt).not.toContain('{directions}')
  for (const file of ['/directions.md', '/check-character.mjs', '/notices.md']) {
    expect((await request.get(file)).ok(), file).toBe(true)
  }
})
