/**
 * Runs after `prisma migrate deploy`, as the owner role: lets the API role log in, creates the admin and, on an
 * empty database, the demo data. Safe to run on every start.
 */
import { createDb } from "../src/server/db.ts";

const { OWNER_DATABASE_URL, APP_DB_PASSWORD, SEED_DEMO = "true" } = process.env;
if (!OWNER_DATABASE_URL || !APP_DB_PASSWORD)
  throw new Error("OWNER_DATABASE_URL and APP_DB_PASSWORD are required");

const db = createDb(OWNER_DATABASE_URL, 1);

// ALTER ROLE takes no parameters, so Postgres itself quotes the password.
const [statement] = await db.$queryRaw<{ sql: string }[]>`
  SELECT format('ALTER ROLE gestor_app LOGIN PASSWORD %L', ${APP_DB_PASSWORD}::text) AS sql`;
if (!statement) throw new Error("could not build the ALTER ROLE statement");
await db.$executeRawUnsafe(statement.sql);

await db.user.upsert({
  where: { username: "admin" },
  create: { username: "admin", role: "ADMIN" },
  update: {},
});

if (SEED_DEMO === "true" && (await db.resource.count()) === 0) await seedDemo();

await db.$disconnect();
console.log("Database ready");

/** A board that shows every state at first sight, around the moment it starts. */
async function seedDemo() {
  const userId = async (username: string) =>
    (await db.user.upsert({ where: { username }, create: { username }, update: {} })).id;
  const [admin, camila, diego] = [await userId("admin"), await userId("camila"), await userId("diego")];

  const item = async (name: string, category: string, fields: Record<string, string>) => {
    const metadata = Object.entries(fields).map(([label, value]) => ({ label, value }));
    return (await db.resource.create({ data: { name, category, metadata } })).id;
  };
  // Two laptops share a name on purpose: their fields are what tells them apart.
  await item("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0141", Color: "Plata" });
  await item("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0142", Color: "Negro espacial" });
  const thinkpad = await item("ThinkPad X1", "Laptops", { "N.º de serie": "TPX-2207", Color: "Negro" });
  const pixel = await item("Pixel 11", "Dispositivos", { Etiqueta: "AND-03", Color: "Verde" });
  const truck = await item("Camioneta Hilux", "Vehículos", {
    Patente: "PRBA-10",
    Color: "Blanco",
    "Marca y modelo": "Toyota Hilux",
  });
  const room = await item("Sala Andes", "Salas", {
    Ubicación: "Piso 3, lado norte",
    Capacidad: "8 personas",
  });

  const HOUR = 3_600_000;
  const thisHour = Math.floor(Date.now() / HOUR) * HOUR;
  const reserve = async (
    resourceId: string,
    owner: string,
    kind: "USAGE" | "MAINTENANCE",
    [from, to]: [number, number],
    reason: string,
  ) => {
    const range = { startsAt: new Date(thisHour + from * HOUR), endsAt: new Date(thisHour + to * HOUR) };
    const idempotencyKey = `demo-${resourceId}-${from}`;
    const { id: reservationId } = await db.reservation.create({
      data: { ...range, resourceId, userId: owner, kind, reason, idempotencyKey, requestHash: "demo" },
    });
    await db.logEntry.create({
      data: {
        ...range,
        action: "RESERVATION_CREATED",
        actorId: owner,
        resourceId,
        reservationId,
        detail: reason,
      },
    });
  };
  await reserve(thinkpad, camila, "USAGE", [-1, 2], "Pruebas de la versión 2.4");
  await reserve(thinkpad, diego, "USAGE", [2, 4], "Capacitación");
  await reserve(pixel, admin, "MAINTENANCE", [-4, -1], "Actualización del sistema");
  await reserve(truck, admin, "MAINTENANCE", [-1, 3], "Cambio de aceite");
  await reserve(truck, diego, "USAGE", [5, 29], "Traslado a Valparaíso");
  await reserve(room, camila, "USAGE", [1, 2], "Reunión de equipo");
  await reserve(room, diego, "USAGE", [2, 3], "Entrevista");
}
