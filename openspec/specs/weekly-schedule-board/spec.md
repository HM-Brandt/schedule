# weekly-schedule-board Specification

## Purpose
Tablero semanal de domingo a sábado donde la persona que planifica programa trabajos del catálogo en días concretos, con hora de inicio, usando arrastrar y soltar en escritorio, tablet y teléfono.

## Requirements

### Requirement: Semana de domingo a sábado
El sistema SHALL mostrar una semana de siete días que empieza en domingo y termina en sábado. Cada día SHALL mostrar su nombre abreviado en inglés (Sun, Mon, Tue, Wed, Thu, Fri, Sat) y su número de día del mes. Al abrir la aplicación SHALL mostrarse la semana que contiene la fecha actual, con el día actual resaltado.

#### Scenario: Apertura en un martes
- **WHEN** la persona abre la aplicación el martes 3 de noviembre de 2026
- **THEN** el tablero muestra los días del domingo 1 al sábado 7 de noviembre de 2026
- **AND** el martes 3 aparece resaltado como día actual

#### Scenario: Encabezado de la semana
- **WHEN** se muestra la semana del 1 al 7 de noviembre de 2026
- **THEN** el encabezado indica el rango "Nov 1 - 7, 2026"

### Requirement: Idioma de la interfaz
El sistema SHALL mostrar todos los textos de la interfaz en inglés, con las fechas en formato estadounidense y las horas en formato de 24 horas. Los mensajes `{"error"}` que envía el servidor SHALL mostrarse tal como llegan.

#### Scenario: Textos en inglés
- **WHEN** se muestra el tablero
- **THEN** las acciones, etiquetas y avisos de la interfaz están en inglés

### Requirement: Navegación entre semanas
El sistema SHALL permitir ir a la semana anterior, a la semana siguiente y volver a la semana actual con una acción "Today". Al cambiar de semana SHALL cargarse los trabajos programados de esa semana.

#### Scenario: Semana siguiente
- **WHEN** la persona está en la semana del 1 al 7 de noviembre de 2026 y pulsa "Next week"
- **THEN** el tablero muestra la semana del 8 al 14 de noviembre de 2026 con sus trabajos programados

#### Scenario: Volver a hoy
- **WHEN** la persona está en una semana distinta a la actual y pulsa "Today"
- **THEN** el tablero muestra la semana que contiene la fecha actual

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

### Requirement: Indicador de trabajo en uso
El sistema SHALL mostrar con un tono atenuado los trabajos del catálogo que tengan al menos una programación en la semana visible, junto con un contador de cuántas veces están programados en esa semana. Los trabajos sin programación en la semana visible SHALL mostrarse con su tono normal y sin contador.

#### Scenario: Trabajo programado dos veces en la semana
- **WHEN** "J-1024 Pintar oficina" está programado el lunes y el miércoles de la semana visible
- **THEN** en el catálogo aparece atenuado con el contador "x2"

#### Scenario: Cambio de semana actualiza el indicador
- **WHEN** la persona pasa a una semana en la que "J-1024 Pintar oficina" no está programado
- **THEN** en el catálogo aparece con su tono normal y sin contador

### Requirement: Programar un trabajo en un día
El sistema SHALL crear una programación cuando la persona suelta un trabajo del catálogo sobre un día. Un mismo trabajo SHALL poder programarse varias veces, tanto en el mismo día como en días distintos. La nueva programación SHALL aparecer en el día de destino sin empleados asignados.

#### Scenario: Soltar un trabajo en un día
- **WHEN** la persona arrastra "J-1031 Jardín Pérez" del catálogo y lo suelta en el jueves
- **THEN** el jueves muestra una tarjeta "J-1031 Jardín Pérez" sin empleados

#### Scenario: Mismo trabajo dos veces el mismo día
- **WHEN** el lunes ya tiene "J-1024 Pintar oficina" y la persona suelta otra vez ese trabajo en el lunes
- **THEN** el lunes muestra dos tarjetas "J-1024 Pintar oficina"

### Requirement: Hora de inicio por defecto
Al crear una programación, el sistema SHALL asignarle como hora de inicio 07:00 si ese mismo trabajo no está programado ese día. Si ya lo está, SHALL asignar la hora en punto siguiente a la hora de inicio más alta de ese trabajo en ese día, con un máximo de 23:00. Las programaciones de otros trabajos no influyen en el cálculo.

#### Scenario: Primer trabajo del día
- **WHEN** la persona suelta "J-1024 Pintar oficina" en un lunes vacío
- **THEN** la programación queda con hora de inicio 07:00

#### Scenario: Otro trabajo en el mismo día
- **WHEN** el lunes tiene "J-1024 Pintar oficina" a las 07:00 y la persona suelta "J-1031 Jardín Pérez" en el lunes
- **THEN** "J-1031 Jardín Pérez" queda con hora de inicio 07:00

#### Scenario: Segunda vez del mismo trabajo
- **WHEN** el lunes tiene "J-1024 Pintar oficina" a las 07:00 y la persona vuelve a soltar ese trabajo en el lunes
- **THEN** la nueva programación queda con hora de inicio 08:00

#### Scenario: Hueco por una programación borrada
- **WHEN** el lunes tenía "J-1024 Pintar oficina" a las 07:00 y a las 08:00, se quitó la de las 07:00 y la persona vuelve a soltar ese trabajo en el lunes
- **THEN** la nueva programación queda con hora de inicio 09:00

#### Scenario: Tope de las 23:00
- **WHEN** el trabajo ya está programado ese día con una hora de inicio de 23:00 y se vuelve a soltar en ese día
- **THEN** la nueva programación queda con hora de inicio 23:00

### Requirement: Solo hora de inicio
El sistema SHALL mostrar en cada programación únicamente su hora de inicio en formato de 24 horas (HH:mm). El sistema SHALL NOT pedir, guardar ni mostrar hora de fin o duración. La persona SHALL poder cambiar la hora de inicio de una programación desde su detalle.

#### Scenario: Tarjeta con hora de inicio
- **WHEN** se muestra una programación con hora de inicio 07:00
- **THEN** la tarjeta muestra "07:00" y ninguna hora de fin

#### Scenario: Editar la hora de inicio
- **WHEN** la persona abre el detalle de una programación y cambia la hora de inicio a 10:30
- **THEN** la tarjeta muestra "10:30" y ocupa su lugar según el orden del día

### Requirement: Comentario de una programación
Cada programación SHALL poder tener un comentario de texto libre. El detalle de la programación SHALL mostrar un campo "Comment" de varias líneas que se guarda al salir del campo si su texto cambió. Un comentario vacío o compuesto solo por espacios SHALL eliminar el comentario. La tarjeta de una programación con comentario SHALL mostrar un icono de comentario con el texto completo como ayuda emergente; una tarjeta sin comentario SHALL NOT mostrar el icono.

#### Scenario: Agregar un comentario
- **WHEN** la persona abre el detalle de "J-1024 Pintar oficina", escribe "Llevar escalera" en "Comment" y sale del campo
- **THEN** se guarda el comentario y la tarjeta muestra el icono de comentario

#### Scenario: Borrar el comentario
- **WHEN** la persona vacía el campo "Comment" de una programación con comentario y sale del campo
- **THEN** la programación queda sin comentario y la tarjeta deja de mostrar el icono

#### Scenario: Salir sin cambios
- **WHEN** la persona entra y sale del campo "Comment" sin cambiar el texto
- **THEN** no se envía ningún cambio al servidor

### Requirement: Cerrar el detalle de una programación
El detalle de una programación SHALL cerrarse con la acción "Close" y también al hacer click o tocar fuera del panel de detalle. Interactuar dentro del panel SHALL NOT cerrarlo. Un cambio que se estaba editando en el panel SHALL guardarse antes de cerrarse. Hacer click en otra tarjeta mientras el detalle está abierto SHALL mostrar el detalle de esa tarjeta. Pulsar "Undo" en el aviso SHALL cerrar el detalle.

#### Scenario: Click fuera del panel
- **WHEN** el detalle de "J-1024 Pintar oficina" está abierto y la persona hace click en una zona vacía del tablero
- **THEN** el detalle se cierra

#### Scenario: Click en otra tarjeta
- **WHEN** el detalle de "J-1024 Pintar oficina" de las 07:00 está abierto y la persona hace click en la tarjeta "J-1024 Pintar oficina" de las 08:00
- **THEN** se muestra el detalle de la programación de las 08:00

#### Scenario: Guardar al cerrar
- **WHEN** la persona escribe "Llevar andamio" en "Comment" y, sin salir antes del campo, hace click fuera del panel
- **THEN** el comentario se guarda y el detalle se cierra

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

### Requirement: Mover una programación a otro día
El sistema SHALL mover una programación al día donde la persona la suelta, conservando sus empleados asignados. La hora de inicio SHALL conservarse, salvo que el mismo trabajo ya esté programado en el día de destino; en ese caso SHALL recalcularse con la regla de hora de inicio por defecto.

#### Scenario: Mover a un día sin ese trabajo
- **WHEN** la persona arrastra "J-1024 Pintar oficina" (07:00, con Ana y Luis) del lunes al martes y el martes no tiene ese trabajo
- **THEN** el martes muestra "J-1024 Pintar oficina" a las 07:00 con Ana y Luis, y el lunes ya no lo muestra

#### Scenario: Mover a un día que ya tiene ese trabajo
- **WHEN** la persona mueve "J-1024 Pintar oficina" (07:00) del lunes al martes y el martes ya tiene ese trabajo a las 07:00
- **THEN** la programación movida queda en el martes con hora de inicio 08:00

### Requirement: Quitar una programación
El sistema SHALL permitir quitar una programación de la semana desde su detalle o arrastrándola de vuelta al catálogo. Al quitarla SHALL desaparecer del día junto con sus asignaciones de empleados, sin afectar al trabajo del catálogo.

#### Scenario: Arrastrar de vuelta al catálogo
- **WHEN** la persona arrastra la tarjeta "J-1031 Jardín Pérez" del jueves al catálogo
- **THEN** el jueves deja de mostrarla y el trabajo sigue en el catálogo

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

### Requirement: Diseño responsivo por tamaño de pantalla
El sistema SHALL adaptar la vista al ancho de pantalla:
- Con 1280 px o más: los siete días en columnas, con el catálogo y el panel de empleados fijos a los lados.
- Entre 1024 y 1279 px: los siete días en columnas a todo el ancho; el catálogo y el panel de empleados SHALL ocultarse y abrirse como paneles plegables con las acciones "Jobs" y "Employees".
- Entre 640 y 1023 px: los siete días apilados, un día por fila de domingo a sábado, con las programaciones de cada día una al lado de la otra y pasando a otra línea cuando no caben; el catálogo y el panel de empleados como paneles plegables con las acciones "Jobs" y "Employees".
- Con menos de 640 px: un solo día a la vez con una tira superior de los siete días.

En todas las disposiciones, el contenido del panel de empleados, incluidos los recuadros de días con trabajo, SHALL caber dentro de cada fila sin salirse.

#### Scenario: Escritorio
- **WHEN** la aplicación se muestra con 1280 px de ancho
- **THEN** se ven los siete días, el catálogo de trabajos y el panel de empleados al mismo tiempo

#### Scenario: Tablet horizontal
- **WHEN** la aplicación se muestra con 1100 px de ancho
- **THEN** se ven los siete días en columnas a todo el ancho, sin catálogo ni panel de empleados a los lados
- **AND** al pulsar "Employees" se abre el panel de empleados

#### Scenario: Tablet vertical
- **WHEN** la aplicación se muestra con 800 px de ancho
- **THEN** se ven los siete días apilados, uno por fila, sin desplazamiento horizontal

#### Scenario: Muchas programaciones en un día apilado
- **WHEN** la aplicación se muestra con 800 px de ancho y el lunes tiene más programaciones de las que caben en una línea
- **THEN** las programaciones del lunes que no caben pasan a la línea siguiente dentro de la fila del lunes

#### Scenario: Recuadros dentro del panel
- **WHEN** el panel de empleados se muestra en cualquier disposición
- **THEN** los siete recuadros de días con trabajo de cada empleado quedan dentro de su fila

#### Scenario: Teléfono
- **WHEN** la aplicación se muestra con 390 px de ancho
- **THEN** se ve un solo día y una tira con los siete días de la semana

### Requirement: Tira de días en teléfono
En teléfono, la tira de días SHALL mostrar para cada día cuántas programaciones tiene y SHALL permitir cambiar el día visible tocándolo. Cada día de la tira SHALL aceptar que se suelte sobre él una programación para moverla a ese día.

#### Scenario: Cambiar de día
- **WHEN** la persona toca el jueves en la tira de días
- **THEN** se muestran las programaciones del jueves

#### Scenario: Mover soltando sobre la tira
- **WHEN** la persona mantiene pulsada una programación del lunes y la suelta sobre el miércoles de la tira
- **THEN** la programación pasa al miércoles

### Requirement: Arrastre táctil sin interferir con el desplazamiento
En pantallas táctiles, el arrastre SHALL activarse solo tras mantener pulsado un elemento unos 250 ms sin moverlo. Un deslizamiento sin esa pausa SHALL desplazar la vista en lugar de arrastrar.

#### Scenario: Deslizar para desplazar
- **WHEN** en una tablet la persona desliza rápidamente el dedo sobre una tarjeta
- **THEN** la vista se desplaza y la tarjeta no se mueve

#### Scenario: Mantener para arrastrar
- **WHEN** la persona mantiene pulsada una tarjeta y luego mueve el dedo
- **THEN** la tarjeta se arrastra

### Requirement: Mover una programación a un día con empleados ausentes
El sistema SHALL NOT mover una programación, ni por arrastre ni con "Move to…", a un día en que alguno de sus empleados asignados está ausente. La programación SHALL quedarse en su día y SHALL mostrarse un mensaje de error que nombra a los empleados ausentes.

#### Scenario: Mover con Ana ausente el martes
- **WHEN** "J-1024 Pintar oficina" del lunes tiene a Ana, Ana está ausente el martes y la persona arrastra la tarjeta al martes
- **THEN** la tarjeta sigue en el lunes con Ana y se muestra un mensaje de error que nombra a Ana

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
Copiar una programación o un día SHALL comportarse como una sola operación: o quedan todas las copias o ninguna. Si el servidor devuelve copias con empleados ausentes en la fecha de destino, el sistema SHALL retirarlos antes de mostrar las copias. La interfaz SHALL mostrar las copias cuando la operación termina, no antes. Mientras se copia, la acción SHALL quedar deshabilitada. Si algún paso falla, el sistema SHALL eliminar las copias ya creadas y mostrar un mensaje de error, y no SHALL aparecer ninguna copia.

#### Scenario: Fallo al copiar un día
- **WHEN** la persona copia un día con tres programaciones y el servidor responde con un error
- **THEN** no aparece ninguna copia y se muestra un mensaje de error que empieza por "Couldn't save the change."

#### Scenario: El servidor incluye a un ausente
- **WHEN** la persona copia "J-1024 Pintar oficina" (con Ana y Luis) al viernes, Luis está ausente el viernes y el servidor devuelve la copia con Ana y Luis
- **THEN** el viernes muestra la copia solo con Ana, y Luis no queda asignado en el servidor

#### Scenario: Ausente en otra semana
- **WHEN** la persona copia un día a una fecha fuera de la semana visible en la que Luis está ausente y el servidor incluye a Luis
- **THEN** al pasar a esa semana, ninguna copia tiene a Luis

#### Scenario: Fallo al consultar las ausencias
- **WHEN** la persona copia una programación y falla la consulta de ausencias de la fecha de destino
- **THEN** no se crea ninguna copia y se muestra un mensaje de error

#### Scenario: Fallo al retirar a un ausente
- **WHEN** el servidor crea las copias con un empleado ausente y rechaza retirarlo
- **THEN** se eliminan todas las copias de esa operación y se muestra un mensaje de error

### Requirement: Switch de nombres completos
Con 640 px de ancho o más, el encabezado de la semana SHALL mostrar un switch "Full names", activado al abrir la aplicación. Activarlo o desactivarlo SHALL cambiar la vista de inmediato, y su estado SHALL mantenerse al cambiar de semana. En teléfono el switch SHALL NOT mostrarse.

#### Scenario: Vista por defecto
- **WHEN** la persona abre la aplicación con 1280 px de ancho
- **THEN** el switch "Full names" está activado y las tarjetas muestran nombres completos

#### Scenario: Desactivar el switch
- **WHEN** la persona desactiva "Full names"
- **THEN** las tarjetas muestran iniciales y los siete días tienen el mismo ancho

#### Scenario: Cambiar de semana
- **WHEN** la persona desactiva "Full names" y pasa a la semana siguiente
- **THEN** el switch sigue desactivado

#### Scenario: Teléfono
- **WHEN** la aplicación se muestra con 390 px de ancho
- **THEN** no aparece el switch "Full names"

### Requirement: Fin de semana reducido
Con "Full names" activado y los días en columnas (1024 px o más), el sábado y el domingo sin programaciones ni ausencias SHALL mostrarse con un ancho reducido, cada uno por separado. Los demás días SHALL repartirse el ancho restante por igual. Un día reducido SHALL seguir aceptando programaciones y ausencias, y SHALL recuperar el ancho normal al recibir una.

#### Scenario: Fin de semana vacío
- **WHEN** el sábado y el domingo no tienen programaciones ni ausencias y "Full names" está activado
- **THEN** ambos se ven más estrechos que los días de lunes a viernes, que tienen el mismo ancho entre sí

#### Scenario: Solo el sábado tiene trabajo
- **WHEN** el sábado tiene una programación y el domingo está vacío
- **THEN** el domingo se ve reducido y el sábado tiene el mismo ancho que el lunes

#### Scenario: Domingo con una ausencia
- **WHEN** el domingo no tiene programaciones y tiene una ausencia
- **THEN** el domingo tiene el mismo ancho que el lunes

#### Scenario: Soltar un job en un día reducido
- **WHEN** la persona suelta un trabajo del catálogo sobre el sábado reducido
- **THEN** el trabajo queda programado el sábado y el sábado recupera el ancho normal

#### Scenario: Entre semana vacío
- **WHEN** el miércoles no tiene programaciones ni ausencias
- **THEN** el miércoles tiene el mismo ancho que el resto de días de lunes a viernes

#### Scenario: Días apilados
- **WHEN** la aplicación se muestra con 800 px de ancho y "Full names" activado
- **THEN** los siete días siguen apilados a todo el ancho
