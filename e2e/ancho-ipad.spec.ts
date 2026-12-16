// Camino feliz del arreglo de ancho en iPad (`src/layout/fitViewport.ts`): a 1180×820 px, el
// navegador debe maquetar la página al ancho visible y no a ~820 px dejando vacía la derecha.
//
// Cubre de `specs/weekly-schedule-board/spec.md` el requisito "Diseño responsivo por tamaño de
// pantalla" (de 1024 a 1279 px, siete columnas a todo el ancho, sin catálogo ni panel de empleados
// a los lados). Se ejecuta en WebKit, el motor de Safari y de los navegadores del iPad.
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00 antes de abrir la app.
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const dia = (page: Page, nombre: string) => page.getByText(nombre, { exact: true }).locator('xpath=../..')

const tablero = (page: Page) => dia(page, 'Sun').locator('xpath=..')

async function medir(elemento: Locator) {
  const caja = await elemento.boundingBox()
  if (!caja) throw new Error('No se pudo medir el elemento')
  return caja
}

test.use({ viewport: { width: 1180, height: 820 } })

test('a 1180×820 px los siete días ocupan una sola fila a todo el ancho y la página no se desplaza en horizontal', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(4)

  // Los siete días, completos, en una sola fila y de izquierda a derecha.
  const cajas = []
  for (const nombre of DIAS) {
    await expect(dia(page, nombre)).toBeInViewport({ ratio: 1 })
    cajas.push(await medir(dia(page, nombre)))
  }
  for (let i = 1; i < cajas.length; i++) {
    expect(Math.abs(cajas[i].y - cajas[0].y)).toBeLessThanOrEqual(1)
    expect(cajas[i].x).toBeGreaterThanOrEqual(cajas[i - 1].x + cajas[i - 1].width)
  }

  // El tablero ocupa el ancho de `main` menos su padding.
  const principal = page.getByRole('main')
  const tableroCaja = await medir(tablero(page))
  const principalCaja = await medir(principal)
  const padding = await principal.evaluate(
    (elemento) => parseFloat(getComputedStyle(elemento).paddingLeft) + parseFloat(getComputedStyle(elemento).paddingRight),
  )
  expect(Math.abs(tableroCaja.width - (principalCaja.width - padding))).toBeLessThanOrEqual(1)

  // La página se maqueta al ancho de la ventana y no se desplaza en horizontal.
  const anchos = await page.evaluate(() => ({
    ventana: window.innerWidth,
    maquetado: document.documentElement.clientWidth,
    documento: document.documentElement.scrollWidth,
  }))
  expect(anchos.ventana).toBe(anchos.maquetado)
  expect(anchos.documento).toBe(anchos.ventana)
  expect(await tablero(page).evaluate((elemento) => elemento.scrollWidth - elemento.clientWidth)).toBe(0)
})
