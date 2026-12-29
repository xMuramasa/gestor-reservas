# Arquitectura

Una API en Hono sobre Bun sirve también la interfaz en React. Postgres guarda los datos y es quien garantiza que no haya
dobles reservas. Todo es TypeScript: la interfaz obtiene sus tipos de las rutas de la API, así que un campo mal escrito no
compila.

## Organización del código

```mermaid
flowchart LR
  web["src/web<br>pantallas"] --> shared["src/shared<br>reglas, validaciones y códigos de error"]
  http["src/server<br>app, http, auth"] --> ops["src/server<br>reservations, board, log, users, resources"]
  http --> shared
  ops --> shared
  ops --> db[("Postgres")]
  web -. "HTTP, con los tipos de las rutas" .-> http
```

- **`src/shared` no conoce HTTP, la base de datos ni la pantalla.** Son funciones puras: quién puede hacer qué, en qué estado está un
  ítem, qué le hace una mantención a una reserva. La API las hace cumplir y la interfaz las usa para anticipar el resultado.
- **Las rutas no deciden.** `app.ts` dice qué acepta cada una, quién puede llamarla y qué responde. Las operaciones fallan con un
  código, y solo `http.ts` sabe qué estado HTTP le corresponde.
- **Agregar algo a medias no compila.** Un código de error exige su estado HTTP y su mensaje. Una acción sobre reservas exige su
  operación en la API, su llamada y su texto. Un tipo de reserva exige sus estados, íconos y textos.
- **Sin capas de más.** No hay interfaces de repositorio, contenedor de dependencias ni una clase por caso de uso: hay una base de
  datos y un despliegue, y los bloqueos y transacciones son la parte delicada, así que conviene verlos. Las dependencias se pasan como
  argumento (`createApp(db)`), y las pruebas usan un Postgres real en lugar de uno simulado.

## Modelo de datos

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
| Uso y mantención son la misma tabla (`reservation`) | Una sola regla impide que se solapen entre sí | Tabla aparte: haría falta coordinar dos reglas |
| El estado del ítem se calcula, no se guarda | No puede quedar desactualizado | Columna `status`: necesita un proceso que la cambie a la hora exacta |
| `metadata` es una lista de pares etiqueta y valor | Los nombres pueden repetirse; la patente o el número de serie los distingue. `jsonb` no conserva el orden de las claves de un objeto, una lista sí | Una columna por característica, o un nombre muy largo |
| `released_at` vacío deja la mantención "pendiente de liberación" | Que venza el plazo no significa que el ítem esté reparado: lo confirma un administrador | Liberar automáticamente |
| Registro de solo inserción | El rol de la API no puede editarlo ni borrarlo | Confiar en que el código no lo haga |
| Prisma 7, con SQL a mano para las restricciones | Modelo legible y consultas con tipos. La versión 8 salió días antes de esta prueba | Solo SQL, o Prisma 8 recién publicado |

## Cero dobles reservas

Hay dos barreras, y cada una cubre lo que la otra no puede.

**1. Restricción de exclusión en Postgres.** Es la garantía final: vale para cualquier cliente, incluso con un error en la API.

```sql
EXCLUDE USING gist (resource_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status = 'ACTIVE')
```

El rango incluye el inicio y excluye el término, por lo que 10:00 a 11:00 y 11:00 a 12:00 pueden ser contiguas.

**2. Bloqueo de la fila del ítem.** Todo cambio en la agenda de un ítem toma primero `SELECT ... FOR NO KEY UPDATE` sobre él, de
modo que se atienden de a uno. Ítems distintos no se esperan. Hace falta por tres motivos:

- Sin él, las inserciones simultáneas a veces se bloquean entre sí al revisar la restricción. Postgres tarda un segundo en
  resolver cada caso. En una prueba con 50 inserciones hubo 49 y tardó más de 30 segundos, aunque nunca hubo doble reserva.
- "No reservar mientras la mantención esté pendiente de liberación" depende de la hora actual, y una restricción no puede
  expresarlo.
- Cancelar las reservas afectadas y crear la mantención debe ocurrir como un solo paso.

Otros casos cubiertos:

- **Reintentos:** cada solicitud lleva una `Idempotency-Key`. Repetirla devuelve la reserva original. Usarla con otros datos da
  error.
- **Cambios mientras el administrador confirma:** envía los identificadores de las reservas que vio. Si apareció otra, recibe la
  lista nueva en lugar de cancelar algo que no revisó.
- **Reloj:** "desde ahora" usa la hora del servidor, leída después de obtener el bloqueo.

Comparación de 100 solicitudes HTTP simultáneas por el mismo horario, hecha con un prototipo antes de construir:

| Variante | Reservas creadas |
|---|---|
| Consultar y luego insertar | 19 a 20 |
| Con la restricción | 1 |
| Con bloqueo y restricción | 1 |

Las pruebas están en `tests/integration/double-booking.test.ts` y, con dos navegadores, en `tests/e2e/double-booking.spec.ts`.
`docker compose run --build --rm race` repite la carrera por HTTP.

## Seguridad

- La API usa un rol de Postgres que no puede cambiar tablas, borrar reservas ni modificar el registro. De una reserva solo puede
  cambiar estado, término, motivo de cierre y liberación. Las migraciones usan otro rol, en un contenedor que termina al acabar.
- Las contraseñas de la base tienen valores por defecto en `compose.yaml` para que baste un comando. Son solo para uso local:
  fuera de ahí se cambian en `.env`, o esa separación de roles pierde sentido.
- Los contenedores corren sin root, sin privilegios de Linux y con el disco de solo lectura. La base no se publica.
- Se guarda solo el hash del token de sesión, en una cookie `HttpOnly`. El ingreso sin contraseña es solo para pruebas.

## Si creciera

**10 veces el tráfico.** La contención es por ítem, así que más ítems no la empeoran, y la API no guarda estado, por lo que se
pueden agregar réplicas con PgBouncer delante de Postgres. Lo primero en encarecerse sería el tablero, que hoy consulta cada 5
segundos: lo cambiaría por avisos con Server-Sent Events y `LISTEN/NOTIFY`. Después, particionar el registro por mes y borrar las
claves de idempotencia antiguas.

**Varios equipos.** Agregaría `team_id` a cada tabla con seguridad a nivel de fila en Postgres, membresías con un rol por equipo,
ingreso real (OIDC) y zona horaria por equipo.
