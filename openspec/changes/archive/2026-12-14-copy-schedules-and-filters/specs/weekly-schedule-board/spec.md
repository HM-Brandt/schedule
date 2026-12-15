# Spec Delta

## ADDED Requirements

### Requirement: Copiar una programación
El sistema SHALL permitir copiar una programación a cualquier fecha, también fuera de la semana visible, con la acción "Copy to…" del detalle y con Alt+arrastre a un día en escritorio. "Copy to…" SHALL proponer el día siguiente. La copia SHALL tener el mismo trabajo, hora de inicio, empleados y comentario. Si ese trabajo ya está programado en la fecha de destino, la hora SHALL calcularse con la regla de hora de inicio por defecto.

#### Scenario: Copiar al día siguiente desde el detalle
- **WHEN** la persona abre "J-1024 Pintar oficina" del lunes (06:30, con Ana y Luis y el comentario "Llevar escalera"), deja en "Copy to…" el martes propuesto y pulsa "Copy"
- **THEN** el martes muestra una nueva "J-1024 Pintar oficina" a las 06:30 con Ana, Luis y el comentario "Llevar escalera", y el lunes conserva la suya

#### Scenario: Copiar con Alt en otro día
- **WHEN** la persona arrastra con Alt "J-1024 Pintar oficina" (con Ana) del lunes al viernes
- **THEN** el lunes conserva su programación y el viernes muestra una nueva "J-1024 Pintar oficina" con Ana

#### Scenario: Copiar a un día que ya tiene ese trabajo
- **WHEN** la persona copia "J-1024 Pintar oficina" (07:00) del lunes al martes y el martes ya tiene ese trabajo a las 07:00
- **THEN** la copia queda en el martes con hora de inicio 08:00

#### Scenario: Copiar a otra semana
- **WHEN** la persona copia "J-1024 Pintar oficina" del viernes al lunes de la semana siguiente y pasa a esa semana
- **THEN** el lunes muestra la copia

### Requirement: Empleados que no se copian
Al copiar una programación o un día, los empleados inactivos y los ausentes en la fecha de destino SHALL NOT copiarse. La copia SHALL crearse con el resto de empleados.

#### Scenario: Copiar con Luis ausente el viernes
- **WHEN** la persona copia "J-1024 Pintar oficina" (con Ana y Luis) del lunes al viernes y Luis está ausente el viernes
- **THEN** el viernes muestra una nueva "J-1024 Pintar oficina" solo con Ana

#### Scenario: Copiar con Pedro inactivo
- **WHEN** la persona copia una programación con Ana (activa) y Pedro (inactivo)
- **THEN** la copia tiene a Ana y no tiene a Pedro

### Requirement: Copiar un día
El encabezado de cada día con al menos una programación SHALL mostrar una acción para copiar el día. La acción SHALL abrir un diálogo que indica cuántas programaciones se copiarán y pide la fecha de destino, con el día siguiente propuesto, y los botones "Copy" y "Cancel". "Copy" SHALL copiar todas las programaciones del día a esa fecha, con las reglas de copiar una programación. Un día sin programaciones SHALL NOT ofrecer la acción.

#### Scenario: Copiar el viernes al lunes siguiente
- **WHEN** el viernes tiene tres programaciones, la persona pulsa copiar en su encabezado, elige el lunes de la semana siguiente y pulsa "Copy"
- **THEN** al pasar a la semana siguiente, el lunes muestra las tres programaciones con sus horas, empleados y comentarios

#### Scenario: Cancelar
- **WHEN** la persona abre el diálogo de copiar el día y pulsa "Cancel"
- **THEN** el diálogo se cierra y no se crea ninguna programación

#### Scenario: Día vacío
- **WHEN** el miércoles no tiene programaciones
- **THEN** su encabezado no muestra la acción de copiar

### Requirement: Copiar es una sola operación
Copiar una programación o un día SHALL guardarse en una sola petición: o se crean todas las copias o ninguna. La interfaz SHALL mostrar las copias cuando el servidor responde, no antes. Mientras se copia, la acción SHALL quedar deshabilitada. Si el servidor rechaza la copia o no responde, SHALL mostrarse un mensaje de error y no SHALL aparecer ninguna copia.

#### Scenario: Fallo al copiar un día
- **WHEN** la persona copia un día con tres programaciones y el servidor responde con un error
- **THEN** no aparece ninguna copia y se muestra un mensaje de error que empieza por "Couldn't save the change."

## MODIFIED Requirements

### Requirement: Catálogo de trabajos
El sistema SHALL mostrar un catálogo con todos los trabajos existentes, cada uno con su `number` y su `name`, ordenados por `number` de mayor a menor comparando su parte numérica. El catálogo SHALL permitir filtrar por texto que coincida con el número o el nombre, sin distinguir mayúsculas de minúsculas; el filtro se aplica en el navegador, sin nuevas peticiones al backend. Un trabajo SHALL permanecer en el catálogo aunque esté programado. Por defecto, el catálogo SHALL ocultar los trabajos cuyo `status` es "Done", sin distinguir mayúsculas ni espacios al principio o al final. Una casilla "Show done", desmarcada al abrir la aplicación, SHALL mostrarlos.

#### Scenario: Orden del catálogo
- **WHEN** existen los trabajos "J-9", "J-10" y "J-1024"
- **THEN** el catálogo los muestra en el orden "J-1024", "J-10", "J-9"

#### Scenario: Búsqueda por número
- **WHEN** la persona escribe "1024" en la búsqueda del catálogo
- **THEN** el catálogo muestra solo los trabajos cuyo número o nombre contiene "1024"

#### Scenario: Trabajo programado sigue en el catálogo
- **WHEN** la persona programa el trabajo "J-1024 Pintar oficina" en el lunes
- **THEN** "J-1024 Pintar oficina" sigue visible en el catálogo

#### Scenario: Trabajos terminados ocultos
- **WHEN** existen "J-1024" con `status` "Open" y "J-1031" con `status` "Done"
- **THEN** el catálogo muestra "J-1024" y no muestra "J-1031"

#### Scenario: Mostrar terminados
- **WHEN** la persona marca "Show done"
- **THEN** el catálogo muestra también "J-1031", en su lugar según el orden

#### Scenario: Programación de un trabajo terminado
- **WHEN** "J-1031" tiene `status` "Done" y está programado el lunes
- **THEN** el lunes sigue mostrando su tarjeta aunque el catálogo lo oculte

### Requirement: Solo hora de inicio
El sistema SHALL mostrar en cada programación únicamente su hora de inicio en formato de 24 horas (HH:mm). El sistema SHALL NOT pedir, guardar ni mostrar hora de fin o duración. La persona SHALL poder cambiar la hora de inicio de una programación desde su detalle.

#### Scenario: Tarjeta con hora de inicio
- **WHEN** se muestra una programación con hora de inicio 07:00
- **THEN** la tarjeta muestra "07:00" y ninguna hora de fin

#### Scenario: Editar la hora de inicio
- **WHEN** la persona abre el detalle de una programación y cambia la hora de inicio a 10:30
- **THEN** la tarjeta muestra "10:30" y ocupa su lugar según el orden del día

### Requirement: Orden de las programaciones dentro del día
El sistema SHALL ordenar las programaciones de cada día por `number` del trabajo de mayor a menor, comparando su parte numérica, igual que el catálogo. Las programaciones del mismo trabajo SHALL ordenarse por hora de inicio ascendente y, con la misma hora, por orden de creación.

#### Scenario: Orden por número de trabajo
- **WHEN** el lunes tiene "J-9" a las 07:00, "J-1024" a las 09:00 y "J-10" a las 08:00
- **THEN** el lunes las muestra en el orden "J-1024", "J-10", "J-9"

#### Scenario: Orden por hora
- **WHEN** el lunes tiene "J-1024" a las 09:00, a las 07:00 y a las 08:00
- **THEN** el lunes las muestra en el orden 07:00, 08:00, 09:00

#### Scenario: Una programación nueva ocupa su lugar
- **WHEN** el lunes tiene "J-1024" y "J-9" y la persona suelta "J-10" en el lunes
- **THEN** el lunes las muestra en el orden "J-1024", "J-10", "J-9"

### Requirement: Deshacer
El sistema SHALL permitir deshacer las acciones de programar, mover, copiar, quitar, cambiar la hora, cambiar el comentario y cambiar empleados. Tras cada acción SHALL mostrarse un aviso breve con la opción "Undo", y en escritorio SHALL funcionar el atajo Ctrl+Z (Cmd+Z en macOS) en orden inverso a las acciones realizadas. Al deshacer, los empleados inactivos SHALL NOT volver a asignarse a una programación que ya no los tenga. Deshacer una copia SHALL quitar todas las programaciones que creó, aunque estén fuera de la semana visible.

#### Scenario: Deshacer un movimiento
- **WHEN** la persona mueve una programación del lunes al jueves y pulsa "Undo" en el aviso
- **THEN** la programación vuelve al lunes con su hora y sus empleados anteriores

#### Scenario: Deshacer un quitar
- **WHEN** la persona quita una programación con dos empleados y un comentario y pulsa Ctrl+Z
- **THEN** la programación vuelve a aparecer en su día con su hora, sus dos empleados y su comentario

#### Scenario: Deshacer un cambio de comentario
- **WHEN** la persona cambia el comentario "Llevar escalera" por "Llevar andamio" y pulsa "Undo"
- **THEN** la programación vuelve a tener el comentario "Llevar escalera"

#### Scenario: Deshacer un quitar con un empleado inactivo
- **WHEN** la persona quita una programación con Ana (activa) y Pedro (inactivo) y pulsa "Undo"
- **THEN** la programación vuelve a su día con su hora y con Ana, sin Pedro

#### Scenario: Deshacer la copia de un día
- **WHEN** la persona copia el lunes, con tres programaciones, al martes y pulsa "Undo"
- **THEN** el martes deja de mostrar las tres copias y el lunes no cambia

### Requirement: Respuesta inmediata y error al guardar
El sistema SHALL reflejar cada cambio en pantalla de inmediato, antes de recibir la confirmación del servidor, salvo copiar, que sigue el requisito "Copiar es una sola operación". Si el servidor rechaza el cambio o no responde, el sistema SHALL revertir el cambio en pantalla y mostrar un mensaje de error.

#### Scenario: Fallo al mover
- **WHEN** la persona mueve una programación al jueves y el servidor responde con un error
- **THEN** la programación vuelve a su día original y se muestra un mensaje de error que empieza por "Couldn't save the change."

## REMOVED Requirements

### Requirement: Duplicar una programación
**Reason**: El botón "Duplicate" duplicaba en el mismo día y confundía. Lo sustituye "Copiar una programación", que copia tal cual, con hora y comentario, a cualquier fecha.
**Migration**: Usar "Copy to…" en el detalle o Alt+arrastre. Para repetir un trabajo el mismo día, se usa "Copy to…" con la misma fecha.

### Requirement: Duplicar a un día con empleados ausentes
**Reason**: Pasa a "Empleados que no se copian", que cubre copiar una programación y copiar un día.
**Migration**: Ninguna: los ausentes en el destino siguen sin copiarse.
