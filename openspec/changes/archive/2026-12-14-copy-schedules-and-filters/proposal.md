# Proposal

## Why

Quien planifica repite mucho trabajo a mano. Un job con sus empleados suele repetirse al día siguiente, y a menudo se repite un día entero, también de una semana a la siguiente. Además, las listas largas de jobs y de empleados no ayudan a ver qué falta, y la otra aplicación, de solo lectura, muestra la programación mientras todavía se está armando.

## What Changes

- **Copiar una programación** a cualquier fecha, también fuera de la semana visible, desde el detalle ("Copy to…") y con Alt+arrastre en escritorio. La copia es tal cual: mismo job, hora de inicio, empleados y comentario. La hora solo se recalcula si ese job ya está en el día de destino. Los empleados inactivos y los ausentes en el destino no se copian.
- **Copiar un día entero** a otra fecha, con un botón en el encabezado del día que abre un diálogo de fecha.
- Copiar se hace con un endpoint nuevo y atómico, se puede deshacer como una sola acción y **no es optimista**: la interfaz muestra las copias cuando el servidor responde.
- **BREAKING**: se quita el botón "Duplicate" del detalle. Alt+arrastre deja de duplicar con la regla de hora por defecto y sin comentario: pasa a copiar tal cual.
- **BREAKING**: las programaciones de cada día se ordenan por número de job de mayor a menor, y después por hora de inicio. Antes se ordenaban solo por hora.
- El catálogo oculta por defecto los jobs con `status` "Done". Una casilla "Show done" los muestra.
- El detalle de una programación muestra las horas trabajadas en la semana visible por cada empleado asignado.
- El panel de empleados tiene un filtro por día: siete recuadros de domingo a sábado con el número de empleados por asignar. Al elegir un día, la lista muestra solo a los que no tienen programaciones ese día y, al final y atenuados, a los ausentes.
- **Publicar días**: cada día tiene un checkbox "Published". Se guarda quién y cuándo lo publicó, y se puede desmarcar. La aplicación de solo lectura solo muestra los días publicados.
- Contrato HTTP: un endpoint para copiar programaciones y tres para días publicados (listar, publicar y despublicar).
- Esquema MySQL: tabla nueva `published_days`. Las tablas existentes no cambian.
- Los datos de prueba (MSW) implementan los endpoints nuevos.

## Capabilities

### New Capabilities
- `schedule-publishing`: publicar y despublicar días del tablero para la aplicación de solo lectura, con quién y cuándo se publicó cada día.

### Modified Capabilities
- `weekly-schedule-board`:
  - Duplicar pasa a copiar tal cual, y se añade copiar un día entero.
  - Cambia el orden dentro del día.
  - El catálogo filtra los jobs "Done".
  - Deshacer incluye copiar.
- `employee-assignment`: filtro de empleados por día en el panel y horas por empleado en el detalle.
- `schedule-api`: endpoint para copiar programaciones, endpoints de días publicados y persistencia de días publicados.

## Impact

- **Frontend**:
  - Tipos, cliente HTTP, consultas y mutaciones de copia y de días publicados.
  - Orden en `schedulesByDay`, filtro de `filterJobs` y acciones de deshacer (`copy` sustituye a `duplicate`).
  - Componentes nuevos: `DayFilter` y `CopyDayDialog`.
  - Componentes que cambian: `ScheduleDetail`, `DayHeading`, `DayColumn`, `JobCatalog`, `EmployeePanel` y `EmployeeItem`.
- **Base de datos**: tabla nueva `published_days`, sin claves foráneas. Sin cambios en tablas existentes.
- **Backend**: lo implementa Carlos, siguiendo `schedule-api`. `docs/api.md` lo redacta Carlos.
- **Aplicación de solo lectura**: fuera de este repositorio. Debe leer los días publicados y mostrar solo esas fechas.
- **Tests existentes**: cambian los que dependen de "Duplicate" y del orden por hora.
- **Fuera de alcance**:
  - Copiar una semana completa en una sola acción.
  - Copiar a varias fechas a la vez.
  - Publicar una foto del día: un día publicado muestra sus cambios en el acto.
  - Recordar los filtros entre sesiones.
