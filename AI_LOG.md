# Registro de uso de IA

Casi todo el código y los documentos los escribió la IA, incluido este registro. Las decisiones de alcance, modelo y producto las
tomé yo, unas veces aceptando su recomendación y otras cambiándola: respondí tres rondas de preguntas antes de que empezara la
aplicación y corregí el modelo de datos antes de construir la interfaz. El registro sale de las notas tomadas durante el trabajo.
Los prompts están en inglés, tal como los escribí.

## Herramientas

| Herramienta | Modelo | Para qué |
|---|---|---|
| Hermes Agent | Claude Opus 5.6 | Conducir el trabajo: preguntas, modelo, API, Docker, pruebas, documentos y revisión |
| Claude Code | Claude Opus 5.6 | Prototipo HTML del tablero y, a partir de él, las pantallas en React |
| Codex CLI | GPT-6.3 Astra | Revisar el código sin conocer la conversación, en modo de solo lectura |

## Prompts clave

**1. Stack y forma de trabajo.** Fijar lo que podía defender y dejar registro desde el principio.

> lets go with the usual typescript so we catch typos earlier, react shadcn (tailwind implicit ofc), i think for the test hono is
> fine, postgres as always. is prisma available for this? [...] make sure to have a restricted access docker user so we dont
> expose vulnerabilities. and build the images on stages so we cache easy. Always unit tests suites, be sure to cover the basics.
> be sure to document every selection you make so we can log it properly.

**2. Concurrencia.** La IA había propuesto solo la restricción de exclusión. Pedí bloqueos, idempotencia y una forma de comprobarlo.

> make sure to include a way to test said double booking. ideally on the home network so we can say it works for sure. i think
> we'll need to check idempotency and include transaction locks so we can test double booking in concurrently as there is an
> explicit clause on the doc.

**3. Modelo de estados.** Simplificar: la mantención como un tipo de reserva, con la misma interfaz y las mismas reglas.

> for now im thinking there are two states for each item -> state ocuppied and unoccupied: schedule usage or maintenance. We can
> recycle the ui and map texts for each case, i think this allows us to treat the maintenance status as an instance of a booking.
> and on both we can assign a 'finish <current status> now' button as you suggested.

**4. Mantención que se pasa de la hora.**

> since it doesnt say, lets add a pending release for an admin to handle. so he or she can extend the maintenance period at will,
> i think this should suffice, let me know if not

**5. Revisión del modelo de datos.** Los nombres únicos no resolvían el problema real, que es reconocer el objeto.

> model approved with caveats, keep the names loose, for this each item usually have a serial number or an identifying feature,
> lets add a metadata json field to the resources [...] in your example i could store an item called auto javier but no
> identifying feature is stored -> we cant actually phisically identify it [...] please include inside the modal for creating
> items an "add field" button which writes in the json metadata column as a label-value pair. be sure to include a 'remove' in
> case a user makes a mistake

**6. Vista de ítems.**

> can we add an item view so we can list all items? with a simple fuzzy find name & metadata search, and a category filter
> (single cat is fine)

**7. Revisión independiente.** Autoricé usar un modelo de otro proveedor para tareas sin contexto. La IA le pidió esto (extracto):

> You are reviewing a small full-stack app you have never seen. Find real defects. [...] For each one give: [...] the exact
> sequence of requests or events that triggers it; what happens; what should happen; the smallest fix. [...] Leave out style,
> naming, missing features and anything you cannot trigger with a concrete sequence.

## Skills e instrucciones personalizadas

- **`grill-me`** (adaptada de mattpocock/skills): entrevista por rondas antes de programar. Cada pregunta trae una recomendación.
- **`impeccable`** (Apache 2.0): criterios de diseño para el prototipo.
- **Skills propias:** `web-app-scaffolding` (mis convenciones para proyectos web), `take-home-tests` (decisiones y prompts
  registrados en el momento), y `claude-code` y `codex` (cómo delegar en cada herramienta).
- **Encargo escrito para las pantallas:** qué archivos podía tocar, qué cambiaba respecto del prototipo, qué pruebas escribir y
  con qué comandos se daba por terminado. Sin red, sin commits y sin tocar el servidor.
- No se usaron servidores MCP ni archivos `CLAUDE.md`.

## Crítica y correcciones

### La IA se equivocó sobre el bloqueo

Afirmó que el bloqueo de fila solo servía para dar mejores mensajes, porque la restricción ya evitaba la doble reserva. Una prueba
que se salta el bloqueo a propósito se quedó pegada 30 segundos. El registro de Postgres mostró 49 *deadlocks*: las inserciones
simultáneas se esperaban unas a otras al revisar la restricción, y Postgres tarda un segundo en resolver cada caso. Nunca hubo
doble reserva, pero en producción se habría visto como una aplicación congelada.

**Cambio:** el bloqueo pasó a ser parte del diseño, y la prueba que lo demuestra quedó en la suite.

### El registro "inmutable" se podía alterar

La IA documentó que la API no podía modificar el registro, y una prueba lo confirmaba intentando editarlo directamente. La
revisión con el otro modelo encontró un camino indirecto: cambiar el `id` de una reserva modificaba en cascada las entradas que la
referencian. Se reprodujo en Postgres antes de aceptarlo.

**Cambio:** el rol de la API solo puede actualizar cuatro columnas de una reserva, y una prueba cubre ese camino.

### Lo que cambié de sus propuestas

| Propuso | Decidí | Por qué |
|---|---|---|
| Sin ingreso, solo un selector de usuarios | Ingreso con usuario y sesiones | Para probar la doble reserva hacen falta sesiones distintas de verdad |
| Un flujo aparte para la mantención | Mantención como tipo de reserva | Una sola regla y una sola interfaz |
| Liberar el ítem solo al vencer la mantención | Pendiente hasta que un administrador lo libere | Que venza el plazo no significa que esté reparado |
| Nombres de ítem únicos | Nombres libres con características | Un nombre no permite reconocer el objeto |
| Límites de duración de 15 minutos a 30 días | Sin límites | Nadie los pidió |
| Editar ítems | Fuera de alcance | Lo importante es la agenda |

### Lo que no se aceptó de la revisión independiente

Reportó 8 hallazgos. Se corrigieron cuatro: el registro, una lectura del tablero en dos consultas que podía mezclar dos momentos,
las extensiones rechazadas que no quedaban registradas y un tope arbitrario de 500 reservas afectadas. También pedía registrar las
solicitudes inválidas, como una fecha pasada: siguen fuera, porque el registro es de choques entre personas. En los otros:

- **Confirmar una mantención cuando una de las reservas mostradas ya se canceló.** Pedía volver a preguntar. No hace falta: lo que
  queda es parte de lo que el administrador ya aceptó. Una prueba deja escrito que es a propósito.
- **Impedir que alguien finalice su reserva si el ítem está pendiente de liberación.** Lo dejaría atado a un ítem que no puede usar.
- **Crear usuario y sesión en una sola transacción.** Si falla lo segundo, basta con ingresar con el mismo nombre.
- **Contraseñas por defecto de la base.** Tiene razón fuera de un entorno local. Se documentó en lugar de exigir configuración
  previa.

### Otros errores encontrados al verificar

- Ítems con el mismo nombre cambiaban de lugar al actualizarse el tablero. Apareció al permitir nombres repetidos, y solo se vio
  usando la aplicación en un navegador.
- En el teléfono, una notificación tapaba el botón para guardar un ítem.
- La suite en Docker mostraba 21 pruebas aprobadas de 118: las demás no llegaban a ejecutarse, porque una dependencia no funciona
  en Bun. Ahora corre en Node.
- Una prueba de navegador pasaba sola y fallaba después de las de base de datos, el orden que indica el README. Con más de un ítem
  pendiente de liberación, apretaba el botón "Resolver" de otro. La IA culpó primero a la velocidad del equipo. Ahora cada botón
  nombra su ítem, lo que también ayuda a quien usa lector de pantalla.

## Cómo se verificó

- **Experimento previo**, con código desechable: 100 solicitudes HTTP simultáneas contra tres variantes. Sin restricción se crearon
  19 a 20 reservas; con ella, siempre 1.
- **118 pruebas** de reglas, componentes y API contra un Postgres real, y **8 de navegador**, entre ellas dos personas que confirman
  en el mismo instante y un reintento después de perder la respuesta del servidor.
- **`docker compose run --rm race`:** 50 usuarios por HTTP y un solo ganador.
- **Dos computadores en la misma red** pidiendo el mismo ítem en el mismo instante, 30 solicitudes cada uno: un ganador en cada una
  de las 4 rondas.
- **A mano, con mi teléfono y mi MacBook**, confirmando a la vez en cada uno. En una ronda ganó `admin` y en la otra un usuario normal,
  con menos de 50 ms entre la reserva y el rechazo. El registro muestra los dos intentos de cada ronda.
- **Revisión en navegador**, hecha por la IA, en tamaño de escritorio y de teléfono, mirando capturas y no solo resultados.
