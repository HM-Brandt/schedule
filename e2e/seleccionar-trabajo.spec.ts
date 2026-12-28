// Camino feliz de la selección de un trabajo, con los mocks de MSW (`VITE_USE_MOCKS=true`): click
// en él en la lista "Jobs" para resaltar sus tarjetas de la semana. El click en un trabajo sin
// programar en la semana ("J-1031") no lo selecciona y quita la selección que hubiera.
//
// El reloj del navegador se fija en el martes 2026-11-03 a las 10:00. La semilla programa lunes 2
// (dos "J-1024"), martes 3 ("J-1019") y jueves 5 ("J-1029", sin empleados).
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const BLANCO = 'rgb(255, 255, 255)'
/** `--color-bg` y `--color-text-muted`: los chips y la franja de la tarjeta atenuada. */
const FONDO_GRIS = 'rgb(244, 246, 250)'
const TEXTO_GRIS = 'rgb(100, 116, 139)'
const FRANJA_GRIS = /rgb\(100, 116, 139\)/
/** Fondo y color de acento del tono de cada trabajo. */
const TONO_PINTAR = { fondo: 'rgb(236, 252, 203)', acento: 'rgb(132, 204, 22)' }
const TONO_VENTANAS = { fondo: 'rgb(254, 243, 199)', acento: 'rgb(245, 158, 11)' }

const dia = (page: Page, nombre: string) => page.getByText(nombre, { exact: true }).locator('xpath=../..')

const tarjetas = (page: Page, numero: string) => page.getByRole('article').filter({ hasText: numero })

const catalogo = (page: Page) => page.getByRole('heading', { name: 'Jobs' }).locator('xpath=..')

const trabajo = (page: Page, numero: string) => catalogo(page).getByRole('listitem').filter({ hasText: numero })

const empleado = (page: Page, nombre: string) =>
  page.getByRole('heading', { name: 'Employees' }).locator('xpath=..').getByRole('listitem').filter({ hasText: nombre })

const seleccionados = (page: Page) => page.locator('li[aria-current="true"]')

const estilos = (elemento: Locator) =>
  elemento.evaluate((nodo) => {
    const { backgroundColor, borderTopColor, boxShadow, opacity } = getComputedStyle(nodo)
    return { backgroundColor, borderTopColor, boxShadow, opacity }
  })

const chip = (page: Page, nombre: string) => page.getByRole('article').getByTitle(nombre).first()

async function esperarResaltadas(page: Page, numero: string, tono: { fondo: string; acento: string }, cuantas: number) {
  await expect(tarjetas(page, numero)).toHaveCount(cuantas)
  for (const tarjeta of await tarjetas(page, numero).all()) {
    await expect(tarjeta).toHaveCSS('background-color', tono.fondo)
    await expect(tarjeta).toHaveCSS('border-top-color', tono.acento)
    await expect(tarjeta).toHaveCSS('opacity', '1')
  }
}

async function esperarAtenuadas(page: Page, numero: string) {
  for (const tarjeta of await tarjetas(page, numero).all()) {
    await expect(tarjeta).toHaveCSS('background-color', BLANCO)
    await expect(tarjeta).toHaveCSS('opacity', '0.5')
    await expect(tarjeta).toHaveCSS('box-shadow', FRANJA_GRIS)
    for (const iniciales of await tarjeta.locator('span[title][data-hue]').all()) {
      await expect(iniciales).toHaveCSS('background-color', FONDO_GRIS)
      await expect(iniciales).toHaveCSS('color', TEXTO_GRIS)
    }
  }
}

/** Empieza a arrastrar `origen` con el ratón y lo deja sobre el centro de `destino`, sin soltar. */
async function llevar(page: Page, origen: Locator, destino: Locator) {
  await expect(origen).toBeInViewport()
  const desde = (await origen.boundingBox())!
  await page.mouse.move(desde.x + desde.width / 2, desde.y + desde.height / 2)
  await page.mouse.down()
  // Primer movimiento corto, por encima de los 5 px que pide el sensor de ratón.
  await page.mouse.move(desde.x + desde.width / 2 + 10, desde.y + desde.height / 2 + 10, { steps: 5 })
  await expect(page.locator('[data-dnd-dragging]')).toHaveCount(1)
  await expect(destino).toBeInViewport()
  const hasta = (await destino.boundingBox())!
  await page.mouse.move(hasta.x + hasta.width / 2, hasta.y + hasta.height / 2, { steps: 20 })
  // @dnd-kit calcula el destino bajo el puntero en los fotogramas siguientes.
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
}

async function soltar(page: Page) {
  await page.mouse.up()
  await expect(page.locator('[data-dnd-dragging]')).toHaveCount(0)
}

async function abrir(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10, 0))
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(4)
  await expect(trabajo(page, 'J-1024')).toHaveAttribute('data-in-use', 'true')
  // Termina la animación de entrada de las tarjetas antes de leer sus estilos.
  for (const tarjeta of await page.getByRole('article').all()) await expect(tarjeta).toHaveCSS('opacity', '1')
}

test('seleccionar un trabajo resalta sus tarjetas, se cambia, se quita con un empleado, con otro click, con un trabajo sin programar y al programar', async ({
  page,
}) => {
  await abrir(page)
  const pintar = trabajo(page, 'J-1024')
  const ventanas = trabajo(page, 'J-1019')
  const sinSeleccion = await estilos(tarjetas(page, 'J-1029'))
  const chipDeAna = await estilos(chip(page, 'Ana López'))
  const chipDeCarlos = await estilos(chip(page, 'Carlos Ruiz'))

  await pintar.click()

  await expect(pintar).toHaveAttribute('aria-current', 'true')
  await expect(seleccionados(page)).toHaveCount(1)
  await expect(pintar).toHaveCSS('border-top-color', 'rgb(79, 70, 229)')
  await expect(pintar).toHaveCSS('background-color', 'rgb(238, 242, 255)')
  await expect(pintar).toHaveCSS('opacity', '1')
  await esperarResaltadas(page, 'J-1024', TONO_PINTAR, 2)
  await esperarAtenuadas(page, 'J-1019')
  await esperarAtenuadas(page, 'J-1029')
  // Los empleados de las tarjetas resaltadas conservan sus colores.
  await expect.poll(() => estilos(chip(page, 'Ana López'))).toEqual(chipDeAna)

  await ventanas.click()

  await expect(ventanas).toHaveAttribute('aria-current', 'true')
  await expect(seleccionados(page)).toHaveCount(1)
  await esperarResaltadas(page, 'J-1019', TONO_VENTANAS, 1)
  await esperarAtenuadas(page, 'J-1024')
  await expect.poll(() => estilos(chip(page, 'Carlos Ruiz'))).toEqual(chipDeCarlos)

  const ana = empleado(page, 'Ana López')
  await ana.click()

  await expect(ana).toHaveAttribute('aria-current', 'true')
  await expect(seleccionados(page)).toHaveCount(1)
  await expect(ventanas).not.toHaveAttribute('aria-current')
  await expect.poll(() => estilos(tarjetas(page, 'J-1029'))).toEqual(sinSeleccion)

  await pintar.click()

  await expect(ana).not.toHaveAttribute('aria-current')
  await esperarResaltadas(page, 'J-1024', TONO_PINTAR, 2)

  await pintar.click()

  await expect(seleccionados(page)).toHaveCount(0)
  await expect(pintar).toHaveCSS('opacity', '0.7')
  await expect.poll(() => estilos(tarjetas(page, 'J-1029'))).toEqual(sinSeleccion)

  await pintar.click()
  await esperarAtenuadas(page, 'J-1029')

  const jardin = trabajo(page, 'J-1031')
  await jardin.click()

  await expect(seleccionados(page)).toHaveCount(0)
  await expect(jardin).not.toHaveAttribute('aria-current')
  // El puntero queda sobre el catálogo: ninguna tarjeta tiene la sombra de `:hover`.
  await expect.poll(() => estilos(tarjetas(page, 'J-1029'))).toEqual(sinSeleccion)
  await expect.poll(() => estilos(chip(page, 'Ana López'))).toEqual(chipDeAna)
  await expect.poll(() => estilos(chip(page, 'Carlos Ruiz'))).toEqual(chipDeCarlos)
  for (const tarjeta of await page.getByRole('article').all()) await expect(tarjeta).toHaveCSS('opacity', '1')

  await pintar.click()
  await esperarAtenuadas(page, 'J-1029')

  // Buscar no quita la selección; se busca para que el trabajo y el jueves se vean a la vez.
  await page.getByRole('searchbox', { name: 'Search jobs' }).fill('1024')
  await expect(pintar).toHaveAttribute('aria-current', 'true')
  await llevar(page, pintar, dia(page, 'Thu'))
  await soltar(page)

  await expect(dia(page, 'Thu').getByRole('article')).toHaveCount(2)
  // El puntero queda sobre una tarjeta del jueves y le daría la sombra de `:hover`.
  await page.mouse.move(0, 0)
  await expect(seleccionados(page)).toHaveCount(0)
  await expect.poll(() => estilos(tarjetas(page, 'J-1029'))).toEqual(sinSeleccion)
})

test('una tarjeta atenuada recupera la opacidad mientras acepta un empleado y, al asignarlo, se quita la selección', async ({
  page,
}) => {
  await abrir(page)
  await trabajo(page, 'J-1024').click()
  const jueves = tarjetas(page, 'J-1029')
  await esperarAtenuadas(page, 'J-1029')

  await llevar(page, empleado(page, 'Elena Díaz'), jueves)

  await expect(jueves).toHaveCSS('opacity', '1')
  await expect(jueves).toHaveCSS('box-shadow', FRANJA_GRIS)
  await expect(seleccionados(page)).toHaveCount(1)

  await soltar(page)

  await expect(jueves.getByTitle('Elena Díaz')).toBeVisible()
  await expect(seleccionados(page)).toHaveCount(0)
  await expect(jueves).toHaveCSS('opacity', '1')
})

test('arrastrar un trabajo del catálogo y soltarlo sin efecto no lo selecciona; el click siguiente sí', async ({
  page,
}) => {
  await abrir(page)
  await page.getByRole('searchbox', { name: 'Search jobs' }).fill('1024')
  const pintar = trabajo(page, 'J-1024')

  // El puntero baja y sube sobre el mismo trabajo: sin la supresión de @dnd-kit sería un click.
  await llevar(page, pintar, pintar)
  await soltar(page)

  await expect(seleccionados(page)).toHaveCount(0)
  await expect(page.getByRole('article')).toHaveCount(4)

  await pintar.click()

  await expect(pintar).toHaveAttribute('aria-current', 'true')
})
