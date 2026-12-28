# Proposal

## Why

Al copiar un job o un día, a veces quedan asignados empleados que están ausentes en la fecha de destino. Además, el tablero no dice cuántos empleados tiene cada job y muestra solo sus iniciales, mientras que sábado y domingo ocupan espacio aunque estén vacíos.

## What Changes

- **Copiar sin ausentes**: el frontend comprueba las ausencias de la fecha de destino y retira de las copias a los empleados ausentes que el servidor haya incluido. Si no puede retirarlos, elimina las copias y muestra un error.
- **Número de empleados**: el encabezado de cada tarjeta muestra cuántos empleados tiene asignados, junto a la hora y el comentario.
- **Switch "Full names"** en computadora y tablet, activado por defecto:
  - Las tarjetas muestran el nombre completo de todos los empleados asignados.
  - En las disposiciones en columnas, sábado y domingo se reducen si no tienen programaciones ni ausencias, y el resto de días gana ese ancho.
  - Al desactivarlo vuelve la vista anterior: iniciales, "+N" y siete columnas iguales.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `weekly-schedule-board`: copiar puede necesitar más de una petición para retirar a los ausentes; se añaden el switch "Full names" y el fin de semana reducido.
- `employee-assignment`: la tarjeta muestra nombres completos o iniciales según el switch, y el número de empleados asignados.

## Impact

- **Frontend**: `useCopySchedules`, `App`, `WeekHeader`, `WeekBoard`, `DayColumn`, `ScheduleCard` y `src/lib/dates.ts`.
- **Contrato HTTP y base de datos**: sin cambios. Se usan endpoints existentes. `schedule-api` ya exige que el servidor omita a los ausentes al copiar.
- **Tests existentes**: cambian los que esperan iniciales en la vista por defecto de computadora y tablet.
- **Fuera de alcance**:
  - Corregir el backend.
  - Avisar de qué empleados no se copiaron.
  - Recordar el estado del switch al recargar.
  - Cambiar los nombres o el ancho en teléfono.
