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

if (SEED_DEMO === "true" && (await db.resource.count()) === 0) {
  await db.user.createMany({
    data: ["camila", "diego"].map((username) => ({ username })),
    skipDuplicates: true,
  });
  // Two laptops share a name on purpose: their fields are what tells them apart.
  const item = (name: string, category: string, fields: Record<string, string>) => ({
    name,
    category,
    metadata: Object.entries(fields).map(([label, value]) => ({ label, value })),
  });
  await db.resource.createMany({
    data: [
      item("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0141", Color: "Plata" }),
      item("MacBook Pro 14", "Laptops", { "N.º de serie": "MBP-0142", Color: "Negro espacial" }),
      item("ThinkPad X1", "Laptops", { "N.º de serie": "TPX-2207", Color: "Negro" }),
      item("Pixel 11", "Dispositivos", { Etiqueta: "AND-03", Color: "Verde" }),
      item("Camioneta Hilux", "Vehículos", {
        Patente: "PRBA-10",
        Color: "Blanco",
        "Marca y modelo": "Toyota Hilux",
      }),
      item("Sala Andes", "Salas", { Ubicación: "Piso 3, lado norte", Capacidad: "8 personas" }),
    ],
  });
}

await db.$disconnect();
console.log("Database ready");
