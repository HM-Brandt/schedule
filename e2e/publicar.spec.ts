// Tarea 6.2 de `copy-schedules-and-filters`: camino feliz de marcar y desmarcar "Published" en el
// encabezado de un día, con los datos de prueba de MSW (`VITE_USE_MOCKS=true`). Escenarios de
// `specs/schedule-publishing/spec.md` (checkbox, ayuda y aspecto de borrador).
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00 antes de abrir la app.
// La semilla publica el lunes 2 ("Demo User") y deja el resto de los días como borrador.
// No se prueba "al recargar sigue marcado": los mocks guardan los datos en memoria y los pierden
// al recargar.
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

/** Abre la app con el reloj fijado y espera a que carguen las programaciones visibles. */
async function abrir(page: Page, tarjetasVisibles: number) {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(tarjetasVisibles)
}

/** Encabezado del día con nombre abreviado `nombre` ("Tue") en el tablero de escritorio. */
const encabezado = (page: Page, nombre: string) => page.getByText(nombre, { exact: true }).locator('xpath=..')

/** Checkbox "Published" del encabezado `encabezado`. */
const casilla = (encabezado: Locator) => encabezado.getByRole('checkbox', { name: 'Published' })

test.describe('escritorio, 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('marcar "Published" en el martes muestra la ayuda con la fecha y el usuario, y desmarcarla lo deja en borrador', async ({
    page,
  }) => {
    await abrir(page, 4)
    const lunes = encabezado(page, 'Mon')
    const martes = encabezado(page, 'Tue')

    // El día publicado por la semilla aparece marcado y sin aspecto de borrador; el martes, no.
    await expect(casilla(lunes)).toBeChecked()
    await expect(lunes).not.toHaveClass(/draft/)
    await expect(casilla(martes)).not.toBeChecked()
    await expect(martes).toHaveClass(/draft/)

    // Marcar el martes: queda marcado, sin borrador y con la ayuda "Published <MMM d>, <HH:mm> by Demo User".
    await casilla(martes).click()
    await expect(casilla(martes)).toBeChecked()
    await expect(martes).not.toHaveClass(/draft/)
    await expect(martes.getByText('Published')).toHaveAttribute(
      'title',
      /^Published [A-Z][a-z]{2} \d{1,2}, \d{2}:\d{2} by Demo User$/,
    )

    // Desmarcarlo: vuelve al aspecto de borrador y el lunes no cambia.
    await casilla(martes).click()
    await expect(casilla(martes)).not.toBeChecked()
    await expect(martes).toHaveClass(/draft/)
    await expect(casilla(lunes)).toBeChecked()
  })
})

test.describe('teléfono, 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('el checkbox "Published" del día visible está disponible y se puede marcar', async ({ page }) => {
    await abrir(page, 1)
    const casillaDelDia = page.getByRole('checkbox', { name: 'Published' })
    await expect(casillaDelDia).toBeVisible()
    await expect(casillaDelDia).not.toBeChecked()

    await casillaDelDia.click()
    await expect(casillaDelDia).toBeChecked()
  })
})
