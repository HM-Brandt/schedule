// Tarea 6.2 de `copy-schedules-and-filters`: camino feliz de copiar una programación desde el
// detalle y de copiar un día a la semana siguiente (con deshacer), con los datos de prueba de MSW
// (`VITE_USE_MOCKS=true`). Escenarios de `specs/weekly-schedule-board/spec.md` ("Copiar una
// programación", "Copiar un día", "Copiar es una sola operación") y de `schedule-api`.
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00 antes de abrir la app.
// La semilla programa esa semana:
// - lunes 2: "J-1024 Pintar oficina" a las 07:00 con Ana López y Luis Martínez (comentario
//   "Llevar escalera"), y a las 08:00 con Ana;
// - martes 3: "J-1019 Cambiar ventanas" a las 07:00 con Carlos Ruiz;
// - jueves 5: "J-1029 Instalar lámparas" a las 09:30, sin empleados.
// La semana siguiente (8 al 14) está vacía.
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

/** Abre la app con el reloj fijado y espera a que carguen las programaciones visibles. */
async function abrir(page: Page, tarjetasVisibles: number) {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(tarjetasVisibles)
}

/** Columna del día con nombre abreviado `nombre` ("Mon"): su encabezado y sus tarjetas. */
const dia = (page: Page, nombre: string) => page.getByText(nombre, { exact: true }).locator('xpath=../..')

/** Textos de los empleados de una tarjeta (nombres completos o, en teléfono, iniciales), en orden. */
const empleadosDe = (tarjeta: Locator) => tarjeta.locator('span[title]:not([aria-label^="Comment:"])')

/** Aviso de acción con el texto `texto` (la página tiene además la región en vivo de @dnd-kit). */
const aviso = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto })

/** Rango de la semana visible en el encabezado. */
const rango = (page: Page) => page.getByRole('heading', { level: 2, name: /\d{4}$/ })

test.describe('escritorio, 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('copiar "J-1024 Pintar oficina" (07:00, con Ana, Luis y comentario) del lunes al martes desde el detalle', async ({
    page,
  }) => {
    await abrir(page, 4)
    const lunes = dia(page, 'Mon').getByRole('article')
    const martes = dia(page, 'Tue').getByRole('article')
    const copiaDelMartes = martes.filter({ hasText: 'J-1024' })
    await expect(copiaDelMartes).toHaveCount(0)

    // El detalle propone el día siguiente y "Copy" copia.
    await lunes.filter({ hasText: '07:00' }).click()
    const detalle = page.getByRole('dialog', { name: 'J-1024 Pintar oficina' })
    await expect(detalle).toBeVisible()
    await expect(detalle.getByLabel('Copy to')).toHaveValue('2026-11-03')
    await detalle.getByRole('button', { name: 'Copy', exact: true }).click()

    // La copia aparece en el martes con la misma hora y los mismos empleados.
    await expect(aviso(page, 'Job copied')).toBeVisible()
    await expect(copiaDelMartes).toHaveCount(1)
    await expect(copiaDelMartes).toContainText('Pintar oficina')
    await expect(copiaDelMartes).toContainText('07:00')
    await expect(empleadosDe(copiaDelMartes)).toHaveText(['Ana López', 'Luis Martínez'])
    await expect(copiaDelMartes.locator('[aria-label^="Comment:"]')).toHaveCount(0)
    await expect(martes).toHaveCount(2)

    // El original sigue en su día, con sus dos programaciones.
    await expect(lunes).toHaveCount(2)
    await expect(empleadosDe(lunes.filter({ hasText: '07:00' }))).toHaveText(['Ana López', 'Luis Martínez'])

    // La copia no lleva comentario y el original lo conserva.
    await expect(lunes.filter({ hasText: '07:00' }).locator('[aria-label="Comment: Llevar escalera"]')).toBeVisible()
    await detalle.getByRole('button', { name: 'Close' }).click()
    await expect(detalle).toHaveCount(0)
    await copiaDelMartes.click()
    await expect(page.getByRole('dialog', { name: 'J-1024 Pintar oficina' }).getByLabel('Comment')).toHaveValue('')
  })

  test('copiar el lunes a la semana siguiente muestra las copias con sus horas y empleados, y "Undo" las quita', async ({
    page,
  }) => {
    await abrir(page, 4)
    const lunes = dia(page, 'Mon').getByRole('article')
    await expect(lunes).toHaveCount(2)

    // El diálogo del día indica cuántas programaciones se copiarán.
    await dia(page, 'Mon').getByRole('button', { name: 'Copy day' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Copy day' })
    await expect(dialogo).toContainText('2 jobs will be copied')
    await dialogo.getByLabel('Copy to').fill('2026-11-09')
    await dialogo.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(aviso(page, '2 jobs copied to Mon, Nov 9')).toBeVisible()

    // El lunes original no cambia y la semana siguiente muestra las copias.
    await expect(lunes).toHaveCount(2)
    await page.getByRole('button', { name: 'Next week' }).click()
    await expect(rango(page)).toHaveText('Nov 8 - 14, 2026')
    await expect(lunes).toHaveCount(2)
    await expect(lunes.nth(0)).toContainText('J-1024')
    await expect(lunes.nth(0)).toContainText('07:00')
    await expect(empleadosDe(lunes.nth(0))).toHaveText(['Ana López', 'Luis Martínez'])
    await expect(lunes.nth(1)).toContainText('J-1024')
    await expect(lunes.nth(1)).toContainText('08:00')
    await expect(empleadosDe(lunes.nth(1))).toHaveText(['Ana López'])
    await expect(page.locator('article [aria-label^="Comment:"]')).toHaveCount(0)

    // "Undo" borra las copias y el día original sigue igual.
    await aviso(page, '2 jobs copied to Mon, Nov 9').getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByRole('article')).toHaveCount(0)
    await page.getByRole('button', { name: 'Previous week' }).click()
    await expect(rango(page)).toHaveText('Nov 1 - 7, 2026')
    await expect(page.getByRole('article')).toHaveCount(4)
    await expect(lunes).toHaveCount(2)
    await expect(empleadosDe(lunes.filter({ hasText: '07:00' }))).toHaveText(['Ana López', 'Luis Martínez'])
    await expect(empleadosDe(lunes.filter({ hasText: '08:00' }))).toHaveText(['Ana López'])
    await expect(lunes.filter({ hasText: '07:00' }).locator('[aria-label="Comment: Llevar escalera"]')).toBeVisible()
  })
})
