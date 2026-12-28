// Camino feliz de la selección de un empleado, con los mocks de MSW (`VITE_USE_MOCKS=true`): click
// en su card del panel "Employees" para resaltar sus trabajos de la semana.
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00. La semilla programa lunes 2
// (dos "J-1024" con Ana López; la de las 07:00 también con Luis Martínez), martes 3 (Carlos Ruiz)
// y jueves 5 (sin empleados). Para que Ana tenga trabajos en varios días, antes de seleccionarla
// se la asigna arrastrándola al martes y al jueves.
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const BLANCO = 'rgb(255, 255, 255)'
/** `--color-bg` y `--color-text-muted`: el chip en gris. */
const FONDO_GRIS = 'rgb(244, 246, 250)'
const TEXTO_GRIS = 'rgb(100, 116, 139)'

const dia = (page: Page, nombre: string) => page.getByText(nombre, { exact: true }).locator('xpath=../..')

const tarjeta = (page: Page, nombre: string, texto: string) =>
  dia(page, nombre).getByRole('article').filter({ hasText: texto })

const panel = (page: Page) => page.getByRole('heading', { name: 'Employees' }).locator('xpath=..')

const enElPanel = (page: Page, nombre: string) => panel(page).getByRole('listitem').filter({ hasText: nombre })

/** Chips de `nombre` en las tarjetas del tablero. */
const chips = (page: Page, nombre: string) => page.getByRole('article').getByTitle(nombre)

const seleccionadas = (page: Page) => page.locator('li[aria-current="true"]')

const colores = (elemento: Locator) =>
  elemento.evaluate((nodo) => {
    const { color, backgroundColor } = getComputedStyle(nodo)
    return { color, backgroundColor }
  })

/** Comprueba que todos los chips de `nombre` están resaltados: texto blanco sobre su tono. */
async function esperarResaltado(page: Page, nombre: string, cuantos: number) {
  await expect(chips(page, nombre)).toHaveCount(cuantos)
  for (const chip of await chips(page, nombre).all()) {
    await expect(chip).toHaveCSS('color', BLANCO)
    await expect(chip).not.toHaveCSS('background-color', FONDO_GRIS)
  }
}

async function esperarEnGris(page: Page, nombre: string) {
  for (const chip of await chips(page, nombre).all()) {
    await expect(chip).toHaveCSS('background-color', FONDO_GRIS)
    await expect(chip).toHaveCSS('color', TEXTO_GRIS)
  }
}

/** Arrastra `origen` hasta el centro de `destino` con el ratón y lo suelta. */
async function arrastrar(page: Page, origen: Locator, destino: Locator) {
  await expect(origen).toBeInViewport()
  const desde = (await origen.boundingBox())!
  await page.mouse.move(desde.x + desde.width / 2, desde.y + desde.height / 2)
  await page.mouse.down()
  // Primer movimiento corto, por encima de los 5 px que pide el sensor de ratón.
  await page.mouse.move(desde.x + desde.width / 2 + 10, desde.y + desde.height / 2 + 10, { steps: 5 })
  await expect(page.locator('[data-dnd-dragging]')).toHaveCount(1)
  const hasta = (await destino.boundingBox())!
  await page.mouse.move(hasta.x + hasta.width / 2, hasta.y + hasta.height / 2, { steps: 20 })
  // @dnd-kit calcula el destino bajo el puntero en los fotogramas siguientes.
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  await page.mouse.up()
  await expect(page.locator('[data-dnd-dragging]')).toHaveCount(0)
}

test('seleccionar un empleado resalta sus trabajos de la semana, se cambia, se quita con otro click y al asignar', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(4)
  await expect(panel(page).getByRole('listitem')).toHaveCount(7)

  const ana = enElPanel(page, 'Ana López')
  const carlos = enElPanel(page, 'Carlos Ruiz')
  const elena = enElPanel(page, 'Elena Díaz')
  const jueves = tarjeta(page, 'Thu', 'J-1029')

  await arrastrar(page, ana, tarjeta(page, 'Tue', 'J-1019'))
  await arrastrar(page, ana, jueves)
  await expect(chips(page, 'Ana López')).toHaveCount(4)
  // Soltar tras un arrastre no selecciona.
  await expect(seleccionadas(page)).toHaveCount(0)

  const sinResaltar = await colores(chips(page, 'Luis Martínez'))

  await ana.click()

  await expect(ana).toHaveAttribute('aria-current', 'true')
  await expect(seleccionadas(page)).toHaveCount(1)
  await expect(ana).toHaveCSS('border-top-color', 'rgb(79, 70, 229)')
  await expect(ana).toHaveCSS('background-color', 'rgb(238, 242, 255)')
  await esperarResaltado(page, 'Ana López', 4)
  await esperarEnGris(page, 'Luis Martínez')
  await esperarEnGris(page, 'Carlos Ruiz')

  await carlos.click()

  await expect(carlos).toHaveAttribute('aria-current', 'true')
  await expect(seleccionadas(page)).toHaveCount(1)
  await esperarResaltado(page, 'Carlos Ruiz', 1)
  await esperarEnGris(page, 'Ana López')

  await carlos.click()

  await expect(seleccionadas(page)).toHaveCount(0)
  await expect.poll(() => colores(chips(page, 'Luis Martínez'))).toEqual(sinResaltar)

  await ana.click()
  await esperarResaltado(page, 'Ana López', 4)

  await arrastrar(page, elena, jueves)

  await expect(jueves.getByTitle('Elena Díaz')).toBeVisible()
  await expect(seleccionadas(page)).toHaveCount(0)
  await expect.poll(() => colores(chips(page, 'Luis Martínez'))).toEqual(sinResaltar)
})

test('arrastrar una card de empleado y soltarla sobre sí misma no la selecciona; el click siguiente sí', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(4)
  const elena = enElPanel(page, 'Elena Díaz')
  await expect(elena).toBeVisible()

  // El puntero baja y sube sobre la misma card: sin la supresión de @dnd-kit sería un click.
  await arrastrar(page, elena, elena)

  await expect(seleccionadas(page)).toHaveCount(0)

  await elena.click()

  await expect(elena).toHaveAttribute('aria-current', 'true')
})
