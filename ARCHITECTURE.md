# Arquitectura

Una API en Hono sobre Bun sirve también la interfaz en React. Postgres guarda los datos y garantiza que no haya dobles reservas.
Todo es TypeScript, y la interfaz obtiene sus tipos de las rutas de la API: un campo mal escrito no compila.

## Modelo de datos

Una sola base relacional y normalizada guarda el estado actual, hace cumplir las reglas críticas y conserva un registro de auditoría.

```mermaid
erDiagram
  app_user ||--o{ reservation : "books"
  resource ||--o{ reservation : "is occupied by"
  app_user ||--o{ session : "signs in with"
  app_user ||--o{ log_entry : "performs"
  resource |o--o{ log_entry : "appears in"
  reservation |o--o{ log_entry : "appears in"

  app_user {
    uuid id PK
    text username UK
    enum role "USER or ADMIN"
    timestamptz created_at
  }
  resource {
    uuid id PK
    text name
    text category
    jsonb metadata "label and value pairs"
    timestamptz created_at
  }
  reservation {
    uuid id PK
    uuid resource_id FK
    uuid user_id FK,UK
    enum kind "USAGE or MAINTENANCE"
    enum status "ACTIVE or CANCELLED"
    timestamptz starts_at
    timestamptz ends_at
    text reason "optional"
    text close_reason "optional"
    timestamptz released_at "optional"
    text idempotency_key UK
    text request_hash
    timestamptz created_at
  }
  session {
    text token_hash PK
    uuid user_id FK
    timestamptz expires_at
  }
  log_entry {
    uuid id PK
    enum action
    uuid actor_id FK
    uuid resource_id FK "optional"
    uuid reservation_id FK "optional"
    timestamptz starts_at "optional"
    timestamptz ends_at "optional"
    text detail "optional"
    timestamptz created_at
  }
```

| Decisión | Por qué | Alternativa descartada |
|---|---|---|
| Postgres | Sus restricciones de exclusión sobre rangos de tiempo impiden los solapes en la propia base | MySQL o SQLite: no las tienen, y la garantía dependería de *triggers* o del código |
| Uso y mantención en la misma tabla, distinguidos por `kind` (la idea de *Single Table Inheritance*, sin jerarquía de clases) | Una sola regla impide que se solapen entre sí | Tabla aparte: haría falta coordinar dos reglas |
| El estado del ítem se calcula a partir de sus reservas, no se guarda | No puede quedar desactualizado | Columna `status`: necesita un proceso que la cambie a la hora exacta |
| `metadata` en `jsonb`, como lista de pares etiqueta y valor | Los nombres pueden repetirse; la patente o el número de serie los distingue. Una lista conserva el orden, las claves de un objeto no | Una columna por característica, o una tabla entidad-atributo-valor para datos que siempre se leen juntos |
| Una mantención vencida con `released_at` vacío queda "pendiente de liberación" | Que venza el plazo no significa que el ítem esté reparado: lo confirma un administrador | Liberar automáticamente |
| Registro de auditoría de solo inserción | La API guarda cada cambio y su entrada en la misma transacción, y el rol de la API no puede editarla ni borrarla | *Event sourcing*: reconstruir el estado desde el registro complicaría cada consulta sin que haga falta |
| Prisma 7, con SQL a mano para las restricciones | Modelo legible y consultas con tipos. La versión 8 salió días antes de esta prueba | Solo SQL, o Prisma 8 recién publicado |

## Cero dobles reservas

Hay dos barreras, y cada una cubre lo que la otra no puede.

**1. Restricción de exclusión en Postgres.** Es la garantía final: vale para cualquier cliente, incluso con un error en la API.

```sql
EXCLUDE USING gist (resource_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status = 'ACTIVE')
```

El rango incluye el inicio y excluye el término, por lo que 10:00 a 11:00 y 11:00 a 12:00 pueden ser contiguas.

**2. Bloqueo pesimista de la fila del ítem** (*Coarse-Grained Lock*: uno solo protege todas sus reservas). Todo cambio en la agenda
toma primero `SELECT ... FOR NO KEY UPDATE` sobre el ítem, de modo que se atienden de a uno. Hace falta por tres motivos:

- Sin él, las inserciones simultáneas a veces caen en un *deadlock* al revisar la restricción, y Postgres espera un segundo antes de
  detectar cada uno. En una prueba con 50 inserciones hubo 49 *deadlocks* y tardó más de 30 segundos, sin ninguna doble reserva.
- "No reservar mientras la mantención esté pendiente de liberación" depende de la hora actual, y una restricción no puede
  expresarlo.
- Nadie más debe cambiar la agenda entre que se revisan los conflictos y se desplazan las reservas afectadas.

| Alternativa | Por qué no |
|---|---|
| Consultar y luego insertar | En un prototipo, 100 solicitudes HTTP simultáneas por el mismo horario crearon 19 a 20 reservas. Con la restricción, siempre 1 |
| Aislamiento `SERIALIZABLE` | Sirve solo si toda transacción que reserva lo usa y revisa antes la disponibilidad, y hay que reintentar las que Postgres aborta |
| Bloqueo optimista, con una versión por ítem | Dos reservas del mismo ítem en horarios distintos también chocarían, y una tendría que reintentar |

Otros casos cubiertos:

- **Reintentos:** cada solicitud de reserva lleva una `Idempotency-Key`, propia de cada usuario. Repetirla devuelve la misma reserva, y
  usarla con otros datos da error.
- **Cambios mientras el administrador confirma:** envía los identificadores de las reservas que vio. Si apareció otra, recibe la
  lista nueva en lugar de cancelar algo que no revisó.
- **Reloj:** "desde ahora" usa la hora del servidor, leída después de obtener el bloqueo.

La concurrencia y los reintentos se prueban en `tests/integration/double-booking.test.ts`, en `tests/e2e/double-booking.spec.ts` con
dos sesiones de navegador, y por HTTP con `docker compose run --build --rm race`. Lo demás, en `tests/integration/lifecycle.test.ts`.

## Organización del código

```mermaid
flowchart LR
  web["src/web<br>pantallas"] --> shared["src/shared<br>reglas, validaciones y códigos de error"]
  http["src/server<br>app, http, auth"] --> ops["src/server<br>reservations, board, log, users, resources"]
  http --> shared
  ops --> shared
  http -- "sesiones" --> db[("Postgres")]
  ops --> db
  web -. "HTTP, con los tipos de las rutas" .-> http
```

- **`src/shared` no conoce HTTP, la base de datos ni la pantalla.** La API hace cumplir sus reglas y la interfaz las usa para anticipar
  el resultado.
- **Las rutas solo reciben y responden.** Las operaciones fallan con un código, y `http.ts` le asigna su estado HTTP.
- **Agregar algo a medias no compila.** Un código de error exige su estado HTTP y su mensaje. Una acción sobre reservas exige su
  operación en la API, su llamada y su texto.
- **Sin capas de más.** No hay interfaces de repositorio, contenedor de dependencias ni una clase por caso de uso: con una base de
  datos y un despliegue, solo esconderían los bloqueos y las transacciones, que son la parte delicada.

## Seguridad

- La API usa un rol de Postgres que no puede cambiar tablas, borrar reservas ni modificar el registro. De una reserva solo puede
  cambiar estado, término, motivo de cierre y liberación. Las migraciones usan otro rol, en un contenedor que termina al acabar.
- Las contraseñas de la base tienen valores por defecto para que baste un comando. Fuera de un entorno local se cambian en `.env`, o
  esa separación de roles pierde sentido.
- Los contenedores corren sin root, sin privilegios de Linux y con el sistema de archivos raíz de solo lectura. La base no se publica.
- El token de sesión viaja en una cookie `HttpOnly`, y en la base se guarda solo su hash. El ingreso sin contraseña es solo para pruebas.

## Cómo escalaría

**10 veces el tráfico**, en el orden en que aparecerían los problemas:

1. **Tablero.** Las vistas de tablero y de ítems lo consultan entero cada 5 segundos. Lo cambiaría por avisos con Server-Sent Events y
   `LISTEN/NOTIFY`.
2. **API.** No guarda estado en memoria, así que se agregan réplicas, con PgBouncer delante de Postgres. Cada réplica necesita además
   una conexión permanente para los avisos, porque `LISTEN` no funciona en el modo de transacción de PgBouncer.
3. **Un ítem muy pedido.** El bloqueo de un ítem no detiene a los demás, pero cada solicitud que espera ocupa una de las 20 conexiones.
   Limitaría esa espera y pediría reintentar antes de agotarlas.
4. **Datos antiguos.** Particionar el registro por mes, borrar las sesiones vencidas y mover las claves de idempotencia, hoy una
   columna obligatoria de la reserva, a su propia tabla con vencimiento.

**Varios equipos.** Una base y un esquema compartidos, con `team_id` en cada tabla y seguridad a nivel de fila en Postgres. Además,
membresías con un rol por equipo, ingreso real (OIDC) y zona horaria por equipo.
