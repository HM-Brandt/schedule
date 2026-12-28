# Design

## Context

- La motivación está en `proposal.md` y los requisitos en `specs/`.
- `useCopySchedules` (`src/api/mutations.ts`) envía solo `{jobSchedulesIds, date}`. No es optimista: guarda las copias en la caché en `onSuccess`.
- `schedule-api` y `docs/api.md` ya exigen al servidor omitir a los ausentes. El mock lo cumple. No se ha comprobado contra el backend real.
- La fecha de destino puede estar fuera de la semana cargada, así que las ausencias en memoria no bastan.
- `WeekBoard` usa siete columnas iguales desde 1024 px y apila los días entre 640 y 1023 px con una media query. El teléfono usa `DayColumn` sin `WeekBoard`.
- `ScheduleCard` muestra hasta cuatro iniciales (`MAX_INITIALS`) y "+N".

## Goals / Non-Goals

**Goals:**
- Que ninguna copia quede con ausentes, aunque el servidor los incluya.
- Que la vista con el switch desactivado sea la actual, más el contador.

**Non-Goals:**
- Retirar en el frontend a los inactivos que el servidor copie. Sigue siendo responsabilidad del servidor.
- Medir el ancho de los nombres para ajustar las columnas.

## Decisions

### 1. Retirar a los ausentes dentro de la mutación de copia

`mutationFn` de `useCopySchedules`:
1. Pide `getAbsences({ from: date, to: date })`. Si falla, no se copia nada.
2. Llama a `copySchedules`.
3. Por cada copia con algún ausente, llama a `replaceScheduleEmployees` sin ellos y usa su respuesta.
4. Si algún `PUT` falla, elimina todas las copias con `deleteSchedule` y relanza el error original.

- **Por qué en la mutación**: cubre a la vez el detalle, el diálogo del día y Alt+arrastre. `isPending` sigue deshabilitando la acción, y deshacer no cambia, porque la respuesta conserva los ids.
- **Por qué consultar antes**: el fallo más simple ocurre cuando aún no se ha creado nada.
- **Si el servidor cumple el contrato**: no hay ningún `PUT`, solo un `GET` adicional.
- **Alternativa descartada**: corregir solo el backend. Es la solución atómica, pero Carlos eligió el frontend.
- **Alternativa descartada**: N `POST schedules` con los empleados filtrados. Obliga a calcular la hora en el frontend.

### 2. Estado del switch en `App`

`useState(true)` en `App`, que pasa `fullNames` a `WeekBoard` → `DayColumn` → `ScheduleCard`. El switch es un `<input type="checkbox" role="switch">` con etiqueta "Full names" dentro de `WeekHeader`, si `layout !== 'phone'`. En teléfono no se pasa `fullNames`, así que se mantienen las iniciales.

- **Por qué sin `localStorage`**: se pidió activado por defecto. Se puede añadir después sin cambiar el resto.

### 3. Columnas con una variable CSS

`WeekBoard` calcula qué días van reducidos: `fullNames`, `isWeekend(day)` y sin programaciones ni ausencias. Con eso define `--columns`, con `80px` o `minmax(0, 1fr)` por día. El CSS usa `grid-template-columns: var(--columns)`.

- **Por qué una variable**: un `grid-template-columns` en línea anularía la media query que apila los días.
- **Por qué 80 px**: es lo que necesitan "Published" y la zona "Absences", que debe seguir visible para soltar ausencias. `DayColumn` recibe `collapsed` y reduce sus márgenes solo desde 1024 px.
- **`isWeekend`** va en `src/lib/dates.ts` y sustituye el cálculo que ya hace `DayColumn`.

### 4. Nombres completos y contador en `ScheduleCard`

- Con `fullNames` se muestran todos los empleados en una lista vertical, un nombre por línea. Los nombres largos pasan a otra línea, sin recorte. El arrastre y el estilo de inactivo no cambian.
- El contador usa `schedule.employeesIds.length`, que no depende de que los empleados estén cargados. Lleva `aria-label` y no `title`, porque los tests identifican a los empleados por `span[title]`.

## Risks / Trade-offs

- [Entre la copia y el `PUT`, el servidor tiene un instante al ausente asignado] → La interfaz no lo muestra. Solo se elimina corrigiendo el backend.
- [Falla el `PUT` y también el borrado de las copias] → Se muestra el error y `onSettled` recarga las programaciones, así que se ve el estado real del servidor.
- [A 1280 px, con los paneles laterales, cada día pasa solo de unos 99 a 107 px] → Los nombres largos ocupan dos líneas. La mejora es mayor en iPad horizontal y en pantallas anchas.
- [Las tarjetas con muchos empleados son más altas] → Se acepta, porque se pidió ver todos los nombres. El switch permite volver a la vista compacta.
- [Mientras carga la semana, el fin de semana aparece reducido y puede ensancharse al llegar los datos] → Se acepta; ocurre solo durante la carga.
