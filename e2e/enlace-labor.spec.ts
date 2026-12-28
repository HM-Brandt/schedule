// Camino feliz del enlace "Labor" del encabezado con los mocks de MSW (`VITE_USE_MOCKS=true`).
//
// El portal (`https://ckarlosdev.github.io/...`) se intercepta con `context.route`, que también
// cubre la pestaña nueva, para que el test no salga a la red externa.
//
// El código de `page.evaluate` corre en el navegador: necesita los tipos del DOM.
/// <reference lib="dom" />
import { expect, test } from '@playwright/test'

const LABOR_URL = 'https://ckarlosdev.github.io/schedule/'

test('el enlace Labor del encabezado apunta al portal de Labor y al pulsarlo lo abre en una pestaña nueva', async ({ page, context }) => {
  await context.route('https://ckarlosdev.github.io/**', (ruta) =>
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

  const urlDelTablero = page.url()
  const [pestanaNueva] = await Promise.all([context.waitForEvent('page'), enlace.click()])

  await expect(pestanaNueva).toHaveURL(LABOR_URL)
  await expect(page).toHaveURL(urlDelTablero)
  await expect(page.getByRole('heading', { level: 1, name: 'Weekly schedule' })).toBeVisible()
})
