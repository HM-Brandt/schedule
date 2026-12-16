// Camino feliz del enlace "Labor" del encabezado con los mocks de MSW (`VITE_USE_MOCKS=true`).
//
// El portal (`https://ckarlosdev.github.io/...`) se intercepta con `page.route` para que el
// test no salga a la red externa.
//
// El código de `page.evaluate` corre en el navegador: necesita los tipos del DOM.
/// <reference lib="dom" />
import { expect, test } from '@playwright/test'

const LABOR_URL = 'https://ckarlosdev.github.io/jobs-schedule/'

test('el enlace Labor del encabezado apunta al portal de Labor y al pulsarlo navega allí', async ({ page }) => {
  await page.route('https://ckarlosdev.github.io/**', (ruta) =>
    ruta.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Labor</title>' }),
  )

  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem('auth_token', 'token-e2e')
    localStorage.setItem('refresh_token', 'refresh-e2e')
  })
  await page.reload()

  const enlace = page.getByRole('link', { name: 'Labor' })
  await expect(enlace).toBeVisible()
  await expect(enlace).toHaveAttribute('href', LABOR_URL)

  await enlace.click()

  await expect(page).toHaveURL(LABOR_URL)
})
