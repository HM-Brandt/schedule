// Tarea 6.2 de `copy-schedules-and-filters`: camino feliz de la casilla "Show done" del catálogo y
// del filtro de empleados por día, con los datos de prueba de MSW (`VITE_USE_MOCKS=true`).
// Escenarios de `specs/weekly-schedule-board/spec.md` ("Show done") y de
// `specs/employee-assignment/spec.md` (filtro por día y lista filtrada).
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00 antes de abrir la app.
// La semilla programa esa semana: lunes 2 con Ana López (y Luis Martínez, que es "Office" y no sale
// en el panel), martes 3 con Carlos Ruiz, y una ausencia de Sofía Romero el miércoles 4 (Vacation).
// "J-1047 Revisar ascensor" es el único trabajo "Done".
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Abre la app con el reloj fijado y espera a que carguen las programaciones visibles. */
async function abrir(page: Page, tarjetasVisibles: number) {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(tarjetasVisibles)
}

/** Sección del panel de empleados. */
const panel = (page: Page) => page.getByRole('heading', { name: 'Employees' }).locator('xpath=..')

/** Recuadro del filtro del día `nombre` ("Mon") con `n` empleados por asignar. */
const recuadro = (page: Page, nombre: string, n: number) =>
  panel(page).getByRole('button', { name: `${nombre}: ${n} unassigned` })

test.describe('escritorio, 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('"Show done" muestra "J-1047 Revisar ascensor" en su lugar del catálogo y al desmarcarla lo oculta', async ({
    page,
  }) => {
    await abrir(page, 4)
    const catalogo = page.getByRole('heading', { name: 'Jobs' }).locator('xpath=..')
    const trabajos = catalogo.getByRole('list').getByRole('listitem')
    const terminado = trabajos.filter({ hasText: 'J-1047' })
    await expect(trabajos.first()).toContainText('J-1046')
    await expect(terminado).toHaveCount(0)

    await catalogo.getByLabel('Show done').click()

    // El catálogo ordena por número de mayor a menor: J-1047 pasa a ser el primero.
    await expect(terminado).toHaveCount(1)
    await expect(terminado).toContainText('Revisar ascensor')
    await expect(trabajos.nth(0)).toContainText('J-1047')
    await expect(trabajos.nth(1)).toContainText('J-1046')

    await catalogo.getByLabel('Show done').click()
    await expect(terminado).toHaveCount(0)
    await expect(trabajos.first()).toContainText('J-1046')
  })

  test('el filtro por día lista a los no asignados y al final, atenuados, a los ausentes con su tipo', async ({ page }) => {
    await abrir(page, 4)
    const empleados = panel(page).getByRole('listitem')
    await expect(empleados).toHaveCount(7)

    // El lunes Ana tiene programación: el recuadro cuenta a los otros seis y la lista no la muestra.
    const lunes = recuadro(page, 'Mon', 6)
    await expect(lunes).toHaveAttribute('aria-pressed', 'false')
    await lunes.click()
    await expect(lunes).toHaveAttribute('aria-pressed', 'true')
    await expect(empleados).toHaveCount(6)
    await expect(empleados.filter({ hasText: 'Ana López' })).toHaveCount(0)

    // El miércoles Sofía está de vacaciones: va la última, atenuada y con su tipo.
    await recuadro(page, 'Wed', 6).click()
    await expect(empleados).toHaveCount(7)
    const ultima = empleados.last()
    await expect(ultima).toContainText('Sofía Romero')
    await expect(ultima).toContainText('Vacation')
    await expect(ultima).toHaveAttribute('data-absent', 'true')
    await expect(empleados.first()).not.toHaveAttribute('data-absent', 'true')
    await expect(empleados.filter({ hasText: 'Ana López' })).toHaveCount(1)

    // Al volver a pulsar el recuadro, el panel muestra a todos.
    await recuadro(page, 'Wed', 6).click()
    await expect(recuadro(page, 'Wed', 6)).toHaveAttribute('aria-pressed', 'false')
    await expect(empleados).toHaveCount(7)
    await expect(empleados.filter({ hasText: 'Ana López' })).toHaveCount(1)
    await expect(empleados.filter({ hasText: 'Vacation' })).toHaveCount(0)
  })
})
