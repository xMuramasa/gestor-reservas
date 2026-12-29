import { execFileSync } from "node:child_process";

/** Needs an empty Postgres: OWNER_DATABASE_URL, DATABASE_URL (role gestor_app) and APP_DB_PASSWORD. */
export default function setup() {
  const env = { ...process.env, SEED_DEMO: "false" };
  execFileSync("bunx", ["prisma", "migrate", "deploy"], { env, stdio: "inherit" });
  execFileSync("bun", ["scripts/setup-db.ts"], { env, stdio: "inherit" });
}
