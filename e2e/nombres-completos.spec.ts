// Camino feliz del switch "Full names" y del fin de semana reducido (cambio
// `full-names-and-copy-absences`) con los mocks de MSW (`VITE_USE_MOCKS=true`).
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00: la semilla programa lunes,
// martes y jueves, y deja el fin de semana sin programaciones ni ausencias.
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const columna = (page: Page, nombre: string) => page.getByText(nombre, { exact: true }).locator('xpath=../..')

/** Anchos de las siete columnas, de domingo a sábado. */
async function anchos(page: Page): Promise<number[]> {
  const medidas: number[] = []
  for (const nombre of DIAS) {
    const caja = await columna(page, nombre).boundingBox()
    if (!caja) throw new Error(`No se pudo medir la columna ${nombre}`)
    medidas.push(caja.width)
  }
  return medidas
}

/** Comprueba que todos los anchos son iguales, con 1 px de margen por el redondeo. */
function esperarIguales(medidas: number[]) {
  expect(Math.max(...medidas) - Math.min(...medidas)).toBeLessThanOrEqual(1)
}

for (const { ancho, alto } of [
  { ancho: 1280, alto: 800 },
  { ancho: 1180, alto: 820 },
]) {
  test.describe(`${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: alto } })

    test('nombres completos con el fin de semana reducido y, al desactivar "Full names", iniciales y siete días iguales', async ({
      page,
    }) => {
      await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
      await page.goto('/')
      await expect(page.getByRole('article')).toHaveCount(4)

      const interruptor = page.getByRole('switch', { name: 'Full names' })
      const deLasSiete = columna(page, 'Mon').getByRole('article').filter({ hasText: '07:00' })
      const empleados = deLasSiete.locator('span[title]:not([aria-label^="Comment:"])')

      await expect(interruptor).toBeChecked()
      await expect(empleados).toHaveText(['Ana López', 'Luis Martínez'])
      await expect(deLasSiete.getByLabel('2 employees')).toHaveText('2')

      // Sábado y domingo a 80 px; de lunes a viernes, el resto a partes iguales.
      const [domingo, ...resto] = await anchos(page)
      const sabado = resto.pop()!
      expect(Math.abs(domingo - 80)).toBeLessThanOrEqual(1)
      expect(Math.abs(sabado - 80)).toBeLessThanOrEqual(1)
      esperarIguales(resto)
      expect(Math.min(...resto)).toBeGreaterThan(domingo)

      await interruptor.click()

      await expect(interruptor).not.toBeChecked()
      await expect(empleados).toHaveText(['AL', 'LM'])
      await expect(deLasSiete.getByLabel('2 employees')).toHaveText('2')
      esperarIguales(await anchos(page))
    })
  })
}
