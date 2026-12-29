# Registro de uso de IA

Casi todo el código y los documentos los escribió la IA, incluido este registro. Las decisiones de alcance, modelo y producto las
tomé yo, unas veces aceptando su recomendación y otras cambiándola: respondí tres rondas de preguntas antes de que se empezara a
programar la aplicación y corregí el modelo de datos antes de que se construyera la interfaz. Este documento sale de las notas
tomadas durante el trabajo.

Escribí los prompts en inglés. Aquí solo corregí ortografía, puntuación, gramática y abreviaturas; `[...]` marca lo omitido.

## Herramientas

| Herramienta | Modelo | Para qué |
|---|---|---|
| Hermes Agent | Claude Opus 5.6 | Conducir el trabajo: preguntas, modelo, API, Docker, pruebas, documentos y revisión |
| Claude Code | Claude Opus 5.6 | Prototipo HTML del tablero y, a partir de él, las pantallas en React |
| Codex CLI | GPT-6.3 Astra | Revisar el código sin conocer la conversación, en modo de solo lectura, y la redacción de los documentos |

## Prompts clave

**1. Stack y forma de trabajo.** Elegir un stack que pudiera defender y dejar registro de cada decisión desde el principio.

> Let's go with the usual TypeScript so we catch typos earlier, React, shadcn (Tailwind implicit, of course). I think for the test
> Hono is fine, Postgres as always. Is Prisma available for this? [...] Make sure to have a restricted-access Docker user so we
> don't expose vulnerabilities, and build the images in stages so we cache easily. Always include unit test suites, and be sure to
> cover the basics. Be sure to document every selection you make so we can log it properly.

**2. Concurrencia.** La IA había propuesto solo la restricción de exclusión. Pedí bloqueos, idempotencia y una forma de comprobarlo.

> Make sure to include a way to test said double booking, ideally on the home network, so we can say it works for sure. I think
> we'll need to check idempotency and include transaction locks so we can test double booking concurrently, as there is an explicit
> clause in the doc.

**3. Modelo de estados.** Simplificar: la mantención como un tipo de reserva, con la misma interfaz y las mismas reglas.

> For now I'm thinking there are two states for each item -> occupied and unoccupied: schedule usage or maintenance. We can recycle
> the UI and map texts for each case. I think this allows us to treat the maintenance status as an instance of a booking, and on
> both we can assign a 'finish \<current status\> now' button, as you suggested.

**4. Mantención que se pasa de la hora.** El problema no dice qué ocurre, y la IA proponía liberar el ítem al vencer el plazo.

> Since it doesn't say, let's add a pending release for an admin to handle, so he or she can extend the maintenance period at will.
> I think this should suffice. Let me know if not.

**5. Revisión del modelo de datos.** Los nombres únicos no resolvían el problema real, que es reconocer el objeto.

> Model approved with caveats: keep the names loose. For this, each item usually has a serial number or an identifying feature, so
> let's add a metadata JSON field to the resources [...] In your example, I could store an item called Auto Javier, but no
> identifying feature is stored -> we can't actually physically identify it [...] Please include, inside the modal for creating
> items, an "add field" button which writes to the JSON metadata column as a label-value pair. Be sure to include a "remove" in
> case a user makes a mistake.

**6. Vista de ítems.** Tener todos los ítems en una lista y encontrarlos por lo que se sabe de ellos.

> Can we add an item view so we can list all items? With a simple fuzzy find, name & metadata search, and a category filter (a
> single category is fine).

**7. Revisión independiente.** Autoricé usar un modelo de otro proveedor para tareas sin contexto. La IA le pidió esto (extracto):

> You are reviewing a small full-stack app you have never seen. Find real defects. [...] For each one give: [...] the exact
> sequence of requests or events that triggers it; what happens; what should happen; the smallest fix. [...] Leave out style,
> naming, missing features and anything you cannot trigger with a concrete sequence.

## Skills e instrucciones personalizadas

- **`grill-me`** (adaptada de mattpocock/skills): entrevista por rondas antes de programar. Cada pregunta trae una recomendación.
- **`impeccable`** (Apache 2.0): criterios de diseño para el prototipo.
- **Skills propias:** `web-app-scaffolding` (mis convenciones para proyectos web), `take-home-tests` (decisiones y prompts
  registrados en el momento), `claude-code` y `codex` (cómo delegar en cada herramienta).
- **`ponytail`** (plugin de Claude Code, MIT): le pide la solución con menos código posible. Estuvo activo en el prototipo y en las
  pantallas.
- **Archivo de reglas para cada encargo a Claude Code:** trabajar solo en su carpeta, sin red ni commits, y decidir sin preguntar,
  dejándolo anotado.
- **Encargo escrito para las pantallas:** qué archivos podía tocar, qué cambiaba respecto del prototipo, qué pruebas escribir y
  con qué comandos se daba por terminado, sin tocar el servidor.
- No se usaron servidores MCP externos ni archivos `CLAUDE.md`.

## Crítica y correcciones

### La IA se equivocó sobre el bloqueo

Afirmó que el bloqueo de fila solo servía para dar mejores mensajes, porque la restricción ya evitaba la doble reserva. Una prueba
que se salta el bloqueo a propósito quedó detenida más de 30 segundos. El registro de Postgres mostró 49 *deadlocks*: las
inserciones simultáneas se esperaban unas a otras al revisar la restricción, y Postgres espera un segundo antes de detectar cada caso.
Nunca hubo doble reserva, pero en producción se habría visto como una aplicación congelada.

**Cambio:** el bloqueo pasó a ser parte del diseño, y la prueba que lo demuestra quedó en la suite.

### El registro "inmutable" de la aplicación se podía alterar

La IA documentó que la API no podía modificar el registro, y una prueba lo confirmaba intentando editarlo directamente. La
revisión con el otro modelo encontró un camino indirecto: cambiar el `id` de una reserva modificaba en cascada las entradas que la
referencian. Se reprodujo en Postgres antes de aceptarlo.

**Cambio:** el rol de la API solo puede actualizar cuatro columnas de una reserva, y una prueba cubre ese camino.

### Lo que cambié de las propuestas de la IA

| Propuso | Decidí | Por qué |
|---|---|---|
| Sin ingreso, solo un selector de usuarios | Ingreso con usuario y sesiones | Para probar la doble reserva hacen falta sesiones distintas de verdad |
| Una ventana aparte para la mantención | La misma ventana y los mismos botones que una reserva | Una sola interfaz para los dos casos |
| Liberar el ítem automáticamente al vencer la mantención | Pendiente hasta que un administrador lo libere | Que venza el plazo no significa que esté reparado |
| Nombres de ítem únicos | Nombres libres con características | Un nombre, aunque sea único, no permite reconocer el objeto |
| Límites de duración de 15 minutos a 30 días | Sin límites | Nadie los pidió |
| Editar ítems | Fuera de alcance | Lo importante es la agenda |

### Lo que no se aceptó de la revisión independiente

Reportó 8 hallazgos. Se corrigieron cuatro: el registro, una lectura del tablero en dos consultas que podía mezclar dos momentos,
las extensiones rechazadas que no quedaban registradas y un tope arbitrario de 500 reservas afectadas. También pedía registrar las
solicitudes inválidas, como una fecha pasada: siguen fuera, porque se registran los choques entre personas, no los errores de
formulario. En cuanto al resto:

- **Confirmar una mantención cuando una de las reservas mostradas ya se canceló.** Pedía volver a preguntar. No hace falta: lo que
  queda es parte de lo que el administrador ya aceptó. Una prueba deja escrito que es a propósito.
- **Impedir que alguien finalice su reserva si el ítem está pendiente de liberación.** Lo dejaría atado a un ítem que no puede usar.
- **Crear usuario y sesión en una sola transacción.** Si falla lo segundo, basta con ingresar con el mismo nombre.
- **Contraseñas por defecto de la base.** El reparo es válido fuera de un entorno local. Se documentó, en lugar de exigir una
  configuración previa.

### Otros errores encontrados al verificar

- Ítems con el mismo nombre cambiaban de lugar al actualizarse el tablero. El error surgió al permitir nombres repetidos y solo se
  vio usando la aplicación en un navegador.
- En el teléfono, una notificación tapaba el botón para guardar un ítem.
- La suite en Docker mostraba 21 pruebas aprobadas de las 118 que había entonces: las demás no llegaban a ejecutarse, porque una
  dependencia no funciona en Bun. Ahora corre en Node.
- Una prueba de navegador pasaba sola y fallaba después de las de base de datos, el orden que indica el README. Con más de un ítem
  pendiente de liberación, presionaba el botón "Resolver" de otro. La IA culpó primero a la velocidad del equipo. Ahora cada botón
  nombra su ítem, lo que también ayuda a quienes usan un lector de pantalla.
- La IA dejó las notas del proceso fuera del repositorio. Lo hice notar al revisar, y de ahí salió [docs/SPEC.md](docs/SPEC.md). Otra
  revisión sin contexto encontró que varias afirmaciones de ese documento eran más amplias que sus pruebas, y que el tablero se
  corría una hora el día en que se adelanta el reloj. Se corrigieron ambas cosas.
- Pedí una revisión de arquitectura y principios SOLID, que hicieron por separado los dos modelos. Coincidieron en lo principal: reglas
  escritas en más de un lugar. Una ya se contradecía: si la mantención caía sobre una reserva iniciada en ese mismo minuto, la
  pantalla decía que se cancelaría y el servidor la acortaba. Ahora ambos usan la misma función.
- Pedí revisar `ARCHITECTURE.md` y el plan para escalar, escrito por la IA, tenía dos errores. Combinaba PgBouncer y `LISTEN/NOTIFY` sin
  advertir que no funcionan juntos en modo de transacción, y proponía borrar claves de idempotencia que son una columna obligatoria.

## Cómo se verificó

- **Experimento previo**, con código desechable: 100 solicitudes HTTP simultáneas contra tres variantes. Sin restricción se crearon
  entre 19 y 20 reservas; con ella, siempre 1.
- **128 pruebas** de reglas, componentes y API contra un Postgres real, y **8 de navegador**. Una de ellas hace que dos personas
  confirmen en el mismo instante; otra reintenta después de perder la respuesta del servidor.
- **`docker compose run --build --rm race`:** 50 usuarios por HTTP y un solo ganador.
- **Dos computadores en la misma red** pidiendo el mismo ítem en el mismo instante, 30 solicitudes cada uno: un ganador en cada una
  de las 4 rondas.
- **A mano, con mi teléfono y mi MacBook**, confirmando a la vez en cada uno. En una ronda ganó `admin` y en la otra, un usuario
  normal, con menos de 50 ms entre la reserva y el rechazo. El registro muestra los dos intentos de cada ronda.
- **Revisión en el navegador**, hecha por la IA, en tamaño de escritorio y de teléfono, mirando capturas y no solo resultados.
