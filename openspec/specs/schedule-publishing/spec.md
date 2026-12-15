# schedule-publishing Specification

## Purpose
Publicación por día de la programación del tablero, para que la aplicación de solo lectura muestre solo los días que quien planifica marcó como listos.

## Requirements

### Requirement: Checkbox de publicación por día
El encabezado de cada día del tablero SHALL mostrar un checkbox "Published", marcado si el día está publicado y desmarcado si no. Marcarlo SHALL publicar el día y desmarcarlo SHALL despublicarlo, sin pedir confirmación. Un día sin publicar SHALL mostrarse con un aspecto de borrador, distinto del de un día publicado. El checkbox SHALL estar disponible en escritorio, tablet y teléfono.

#### Scenario: Publicar el lunes
- **WHEN** el lunes no está publicado y la persona marca "Published" en su encabezado
- **THEN** el checkbox queda marcado y, al recargar la página, sigue marcado

#### Scenario: Despublicar el lunes
- **WHEN** el lunes está publicado y la persona desmarca "Published"
- **THEN** el checkbox queda desmarcado y el lunes se muestra como borrador

#### Scenario: Día sin programaciones
- **WHEN** el miércoles no tiene programaciones
- **THEN** su encabezado muestra igualmente el checkbox "Published"

### Requirement: Quién y cuándo publicó
El checkbox de un día publicado SHALL mostrar, como ayuda emergente, la fecha y hora local de publicación y quién publicó el día, por ejemplo "Published Dec 14, 16:05 by Demo User". Un día sin publicar SHALL NOT mostrar esa información.

#### Scenario: Ayuda del lunes publicado
- **WHEN** Demo User publicó el lunes el 14 de diciembre a las 16:05, hora local
- **THEN** la ayuda del checkbox del lunes dice "Published Dec 14, 16:05 by Demo User"

### Requirement: Respuesta inmediata al publicar
Marcar o desmarcar "Published" SHALL reflejarse en pantalla de inmediato, antes de la confirmación del servidor. Si el servidor rechaza el cambio o no responde, el checkbox SHALL volver a su estado anterior y SHALL mostrarse un mensaje de error. Publicar y despublicar SHALL NOT entrar en la pila de deshacer.

#### Scenario: Fallo al publicar
- **WHEN** la persona marca "Published" en el lunes y el servidor responde con un error
- **THEN** el checkbox vuelve a quedar desmarcado y se muestra un mensaje de error que empieza por "Couldn't save the change."

#### Scenario: Deshacer no afecta a la publicación
- **WHEN** la persona mueve una programación, publica el lunes y pulsa Ctrl+Z
- **THEN** se deshace el movimiento y el lunes sigue publicado

### Requirement: Regla de lectura para la aplicación de solo lectura
La aplicación de solo lectura SHALL mostrar solo las programaciones cuya fecha está publicada. Los cambios en un día publicado SHALL verse en ella sin volver a publicar, porque la publicación marca el día y no guarda una copia de su estado.

#### Scenario: Día sin publicar
- **WHEN** el martes tiene programaciones y no está publicado
- **THEN** la aplicación de solo lectura no muestra ninguna programación del martes

#### Scenario: Cambio en un día publicado
- **WHEN** el lunes está publicado y la persona asigna a Ana a una programación del lunes
- **THEN** la aplicación de solo lectura muestra a Ana en esa programación
