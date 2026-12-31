// Camino feliz en tablet con los mocks de MSW (`VITE_USE_MOCKS=true`): la zona "Absences" ajustada
// a su contenido en vertical y el encabezado siempre visible en vertical y horizontal.
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00. La semilla programa el lunes 2
// "J-1024 Pintar oficina" a las 07:00 y a las 08:00, y tiene una ausencia de Sofía Romero el
// miércoles 4 (Vacation).
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

async function abrir(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(4)
}

/** Columna del día con nombre abreviado `nombre` ("Mon"): su encabezado, sus tarjetas y sus ausencias. */
const dia = (page: Page, nombre: string) => page.getByText(nombre, { exact: true }).locator('xpath=../..')

async function medir(elemento: Locator) {
  const caja = await elemento.boundingBox()
  if (!caja) throw new Error('No se pudo medir el elemento')
  return caja
}

/** Copia el lunes sobre sí mismo (duplica sus trabajos) hasta que la página se pueda desplazar. */
async function llenarHastaDesplazar(page: Page, minimo: number) {
  const sobrante = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
  const lunes = dia(page, 'Mon').getByRole('article')
  for (let veces = 0; veces < 4 && (await sobrante()) < minimo; veces++) {
    const antes = await lunes.count()
    await dia(page, 'Mon').getByRole('button', { name: 'Copy day' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Copy day' })
    await dialogo.getByLabel('Copy to').fill('2026-11-02')
    await dialogo.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect(lunes).toHaveCount(antes * 2)
  }
  expect(await sobrante()).toBeGreaterThanOrEqual(minimo)
}

test.describe('tablet vertical, 834 px', () => {
  test.use({ viewport: { width: 834, height: 1194 } })

  test('con una ausencia, la zona "Absences" es más estrecha que la fila y el recuadro mide lo que su contenido', async ({
    page,
  }) => {
    await abrir(page)
    const fila = dia(page, 'Wed')
    const zona = fila.getByText('Absences', { exact: true }).locator('xpath=..')
    const recuadro = zona.getByText('Sofía Romero', { exact: true }).locator('xpath=..')
    await expect(recuadro).toContainText('Vacation')

    const anchoFila = (await medir(fila)).width
    const anchoZona = (await medir(zona)).width
    const anchoRecuadro = (await medir(recuadro)).width
    const anchoDelContenido = await recuadro.evaluate((elemento: HTMLElement) => {
      const anterior = elemento.style.width
      elemento.style.width = 'max-content'
      const ancho = elemento.getBoundingClientRect().width
      elemento.style.width = anterior
      return ancho
    })

    expect(anchoZona).toBeLessThan(anchoFila / 2)
    expect(anchoRecuadro).toBeLessThanOrEqual(anchoZona)
    expect(Math.abs(anchoRecuadro - anchoDelContenido)).toBeLessThanOrEqual(1)
  })
})

for (const { ancho, alto } of [
  { ancho: 834, alto: 1194 },
  { ancho: 1180, alto: 820 },
]) {
  test.describe(`tablet, ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: alto } })

    test('con la página desplazada hasta abajo, "Employees" sigue visible y abre el cajón', async ({ page }) => {
      await abrir(page)
      await llenarHastaDesplazar(page, 300)
      const empleados = page.getByRole('button', { name: 'Employees', exact: true })

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))

      // La página se desplazó más que la posición inicial del botón: sin fijarlo, no se vería.
      const desplazado = await page.evaluate(() => window.scrollY)
      expect(desplazado).toBeGreaterThan((await medir(empleados)).y + (await medir(empleados)).height)
      await expect(empleados).toBeInViewport({ ratio: 1 })
      await expect(page.getByRole('heading', { level: 1, name: 'Weekly schedule' })).toBeInViewport()

      await empleados.click()

      const cajon = page.getByRole('dialog', { name: 'Employees' })
      await expect(cajon).toBeInViewport()
      await expect(cajon.getByRole('listitem')).toHaveCount(7)
      // Abrir el cajón no devuelve la página arriba.
      expect(await page.evaluate(() => window.scrollY)).toBe(desplazado)
    })
  })
}
