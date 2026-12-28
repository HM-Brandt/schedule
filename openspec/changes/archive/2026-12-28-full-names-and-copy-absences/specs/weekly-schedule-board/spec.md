# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
