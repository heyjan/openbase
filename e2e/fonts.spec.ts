import { test, expect } from '@playwright/test'
import { coerceDesignSettings, DESIGN_FONT_FAMILIES } from '../shared/design-settings'

test.describe('fonts', () => {
  test('appearance selector saves and restores fonts across reloads', async ({ page }) => {
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD for a dedicated test instance')
    test.setTimeout(120_000)

    const login = await page.request.post('/api/auth/login', {
      data: { email, password }
    })
    expect(login.ok()).toBeTruthy()

    const response = await page.request.get('/api/settings/design')
    expect(response.ok()).toBeTruthy()
    const originalSettings = coerceDesignSettings(await response.json())
    const googleRequests: string[] = []
    page.on('request', request => {
      if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(request.url())) {
        googleRequests.push(request.url())
      }
    })

    try {
      await page.goto('/admin/settings/appearance')
      const selector = page.getByLabel('Font family', { exact: true })

      // End on Inter to cover returning to the default after a different family.
      for (const family of [...DESIGN_FONT_FAMILIES, 'Inter']) {
        await selector.selectOption(family)
        const saved = page.waitForResponse(response =>
          response.url().endsWith('/api/admin/settings') &&
          response.request().method() === 'POST'
        )
        await page.getByRole('button', { name: 'Save design settings', exact: true }).click()
        expect((await saved).ok()).toBeTruthy()
        await expect(page.getByRole('button', { name: 'Save design settings', exact: true })).toBeEnabled()
        const expectedFont = new RegExp(`^["']?${family}["']?, sans-serif$`)
        await expect(page.locator('html')).toHaveCSS('font-family', expectedFont)

        await page.reload()
        await expect(selector).toHaveValue(family)
        await expect(page.locator('html')).toHaveCSS('font-family', expectedFont)
        const loaded = await page.evaluate(async fontFamily => {
          const faces = await document.fonts.load(`400 16px "${fontFamily}"`, 'Openbase')
          return faces.some(face => face.status === 'loaded')
        }, family)
        expect(loaded).toBe(true)
        await expect(page.locator('#openbase-design-font')).toHaveCount(0)
      }

      expect(googleRequests).toEqual([])
    } finally {
      const restored = await page.request.post('/api/admin/settings', {
        data: originalSettings
      })
      expect(restored.ok(), 'Restore the original appearance settings').toBeTruthy()
      const logout = await page.request.post('/api/auth/logout')
      expect(logout.ok()).toBeTruthy()
    }
  })

  for (const family of DESIGN_FONT_FAMILIES) {
    test(`${family} loads all configured weights without Google requests`, async ({ page }) => {
      const googleRequests: string[] = []
      page.on('request', request => {
        if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(request.url())) {
          googleRequests.push(request.url())
        }
      })

      await page.goto('/')

      const loadedWeights = await page.evaluate(async fontFamily => {
        document.documentElement.style.setProperty('--font-sans', `'${fontFamily}', sans-serif`)
        return Promise.all([400, 500, 600, 700].map(async weight => {
          const faces = await document.fonts.load(`${weight} 16px "${fontFamily}"`, 'Openbase')
          return faces.some(face => {
            const numericWeight = (value: string) => {
              if (value === 'normal') return 400
              if (value === 'bold') return 700
              return Number(value)
            }
            const [start = '', end = start] = face.weight.trim().split(/\s+/)
            return face.status === 'loaded' &&
              weight >= numericWeight(start) && weight <= numericWeight(end)
          })
        }))
      }, family)

      expect(loadedWeights).toEqual([true, true, true, true])
      expect(googleRequests).toEqual([])
      await expect(page.locator('#openbase-design-font')).toHaveCount(0)
    })
  }
})
