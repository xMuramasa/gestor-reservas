/**
 * Runs after `prisma migrate deploy`, as the owner role: lets the API role log in, creates the admin and, on an
 * empty database, the demo data. Safe to run on every start.
 */
import { createDb } from "../src/server/db.ts";
import { seedDemo } from "./demo-data.ts";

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

if (SEED_DEMO === "true" && (await db.resource.count()) === 0) await seedDemo(db);

await db.$disconnect();
console.log("Database ready");
