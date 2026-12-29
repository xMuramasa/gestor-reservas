# Especificación y ciclo de desarrollo

Qué tenía que cumplir la aplicación, qué se decidió en cada etapa y dónde se comprueba.

**Cuándo se escribió:** el 29 de diciembre, con la aplicación ya terminada. Reúne las notas fechadas que se tomaron durante el
trabajo, que hasta entonces estaban fuera del repositorio. Las horas son de Santiago. El *porqué* técnico está en
[ARCHITECTURE.md](../ARCHITECTURE.md), el alcance en el [README](../README.md) y el uso de IA en [AI_LOG.md](../AI_LOG.md).

## Requisitos

*Pedido* viene del enunciado. *Agregado* lo decidí yo para cumplirlo bien.

| # | Requisito | Origen | Se cumple cuando | Pruebas |
|---|---|---|---|---|
| R1 | Ver los ítems con su estado y agregar nuevos | Pedido | El estado se calcula a partir de las reservas. Un usuario común puede agregar ítems, y dos con el mismo nombre conservan cada uno sus características | [resources](../tests/integration/resources.test.ts), [rules](../tests/unit/rules.test.ts), [items](../tests/e2e/items.spec.ts) |
| R2 | Reservar por rango de fecha y hora | Pedido | Se reserva desde ahora o a futuro, y dos reservas pueden ser contiguas. Un inicio pasado se rechaza, salvo que hayan transcurrido menos de 60 segundos: entonces cuenta como "ahora" | [rules](../tests/unit/rules.test.ts), [lifecycle](../tests/integration/lifecycle.test.ts), [double-booking](../tests/integration/double-booking.test.ts) |
| R3 | Cero dobles reservas, incluso simultáneas | Pedido | De 100 solicitudes simultáneas se acepta una. Aun sin el bloqueo de la API, la base de datos impide las reservas superpuestas | [double-booking](../tests/integration/double-booking.test.ts), [navegador](../tests/e2e/double-booking.spec.ts), [carrera por HTTP](../scripts/race.ts) |
| R4 | Cancelar reservas y marcar ítems en mantención, sin dejar reservas incoherentes | Pedido | El administrador ve y confirma las reservas afectadas, y el motivo queda guardado | [lifecycle](../tests/integration/lifecycle.test.ts), [navegador](../tests/e2e/lifecycle.spec.ts) |
| R5 | Levantar con un comando | Pedido | `docker compose up --build` basta en un clon nuevo | A mano, en Linux y macOS |
| R6 | Un reintento no reserva dos veces | Agregado | Repetir la solicitud devuelve la reserva original | [double-booking](../tests/integration/double-booking.test.ts), [navegador](../tests/e2e/double-booking.spec.ts) |
| R7 | El ítem no se libera automáticamente al vencer la mantención | Agregado | Queda pendiente de liberación hasta que un administrador la extiende o la libera | [rules](../tests/unit/rules.test.ts), [lifecycle](../tests/integration/lifecycle.test.ts), [navegador](../tests/e2e/lifecycle.spec.ts) |
| R8 | Registro que la aplicación no puede alterar | Agregado | El rol de la API no puede editarlo ni borrarlo, tampoco cambiando los identificadores a los que apunta. Solo lo ve el administrador | [lifecycle](../tests/integration/lifecycle.test.ts) |
| R9 | Encontrar un ítem por lo que se sabe de él | Agregado | La búsqueda tolera un error de tipeo por palabra de cuatro letras o más, y ninguno en las que llevan números, como una patente | [search](../tests/web/lib/search.test.ts), [items-page](../tests/web/items-page.test.tsx) |
| R10 | Usarla desde el teléfono | Agregado | Se reserva desde la tarjeta de un ítem, y las páginas de día, semana e ítems no tienen desplazamiento horizontal | [phone](../tests/e2e/phone.spec.ts) |

## Decisiones

Tres rondas de preguntas antes de programar la aplicación, y tres cambios durante la construcción.

| Etapa | Tema | Decisión | Quién |
|---|---|---|---|
| Ronda 1 | Stack | TypeScript, React, shadcn/ui, Hono, Postgres y Prisma | Yo |
| | Doble reserva | Restricción de exclusión en Postgres | Propuesta de la IA |
| | Concurrencia | Además, bloqueos, idempotencia y una forma de comprobarlo | Yo |
| | Mantención sobre reservas | Mostrar las afectadas, confirmar y guardar el motivo | Propuesta de la IA |
| | Ingreso | Solo usuario, para tener sesiones reales en las pruebas | Yo, en vez de un selector sin ingreso |
| | Contenedores | Imágenes por etapas y usuario con acceso restringido | Yo |
| Ronda 2 | Estados | Ocupado o desocupado. La mantención es un tipo de reserva, con la misma interfaz | Yo, en vez de una ventana aparte |
| | Permisos | Cada usuario cancela o finaliza lo suyo. El administrador, cualquier reserva, y es el único que ve el registro | Yo |
| | Límites | Desde ahora en adelante, sin límites de duración ni por usuario | Yo, en vez de 15 minutos a 30 días |
| | Pruebas de navegador | Playwright, y Testing Library para componentes | Yo, entre las opciones de la IA |
| Ronda 3 | Mantención vencida | Pendiente hasta que un administrador la extienda o la libere | Yo, en vez de liberarla automáticamente |
| | Quién programa mantención | Cualquiera en un horario libre; sobre reservas de uso, solo el administrador | Propuesta de la IA |
| | Registro | Usuarios e ítems nuevos, cada cambio en las reservas y cada intento rechazado por choque | Propuesta de la IA |
| | Interfaz | Tablero tipo Gantt, claro y liviano | Yo |
| Revisión del modelo | Nombres | Pueden repetirse; las características distinguen cada ítem | Yo, en vez de nombres únicos |
| Construcción | Editar ítems | Fuera de alcance | Yo, en vez de agregarlo |
| | Vista de ítems | Lista con búsqueda y filtro por categoría | Yo |

## Ciclo de desarrollo

| Cuándo | Etapa | Resultado | Qué cambió por ella | Commit |
|---|---|---|---|---|
| 28-12, 22:37 | Ronda 1 | Stack y alcance | | |
| 22:40 | Experimento 1, código desechable | Sin restricción: 19 a 20 reservas de 100 solicitudes. Con ella: 1 | Una mantención sin término cancelaría todas las reservas futuras. Se decide exigir un término | |
| 23:11 | Ronda 2 | Estados y permisos | La mantención es un tipo de reserva | |
| 23:12 | Experimento 2, código desechable | Con el límite de 5 s de Prisma, falla una solicitud que espera el bloqueo | Límite de 15 s | |
| 23:22 | Ronda 3 | Mantención vencida, registro, interfaz | | |
| 23:35 | Modelo, API y pruebas, más un prototipo del tablero | Modelo listo para revisión | Las pruebas mostraron que, sin el bloqueo, las reservas simultáneas pueden quedar detenidas varios segundos | |
| 23:50 | Revisión del modelo | Aprobado con cambios | Nombres repetibles y `metadata` | `adfcfd4` |
| 23:57 | Docker y documento de arquitectura | Un comando para levantar y otro para la carrera | | `7cc1876`, `ffe8836` |
| 29-12, 00:15 | Pantallas | Tablero, reservas, registro | | `eba4e5f` |
| 00:21 | Vista de ítems y revisión en el navegador | Búsqueda y filtro | Orden estable entre ítems del mismo nombre; avisos que ya no tapan botones | `28582a2` |
| 00:40 | Pruebas de navegador y revisión independiente | 8 hallazgos | Cuatro correcciones, entre ellas permisos por columna para proteger el registro | `612fbc7`, `4a7e9b0` |
| 00:46 | README, registro de IA y datos de ejemplo | | | `659e7e7` |
| 00:59 | Clon nuevo en un segundo computador | Una prueba fallaba al correr después de las otras | Cada botón "Resolver" nombra su ítem | `fbf0c65` |
| 08:03 | Prueba a mano con teléfono y MacBook | Un ganador en cada ronda | | `5d105c4` |
| 08:22 | Esta especificación | Una revisión sin contexto encontró afirmaciones más amplias que sus pruebas | Se ajustaron, se agregaron los casos que faltaban y se corrigió el tablero en el día del cambio de hora | `4591f0d`, `fcf475c` |
| 09:33 | Revisión de arquitectura y calidad | Había reglas escritas en más de un lugar, y una ya se contradecía | Cada regla en un solo lugar; servidor separado por responsabilidad | `eee34d7` |

El primer commit es posterior a la revisión del modelo, por eso las etapas anteriores no tienen uno.

## Lo que queda abierto

- **Contraseñas de la base:** tienen valores por defecto, aceptables solo en un entorno local.
- **Fechas lejanas:** la API no limita cuánto se puede reservar por adelantado, pero el formulario ofrece los próximos 60 días.
- **Tablero:** consulta cada 5 segundos. Es suficiente para un equipo pequeño y lo primero que cambiaría al crecer.
