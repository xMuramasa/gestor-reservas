import { serveStatic } from "@hono/bun";
import { createApp } from "./app.ts";
import { createDb } from "./db.ts";
import { loadEnv } from "./env.ts";

const env = loadEnv();
const db = createDb(env.DATABASE_URL);
const app = createApp(db, { secureCookie: env.COOKIE_SECURE });
app.use("/*", serveStatic({ root: env.WEB_ROOT }));
app.get("/*", serveStatic({ path: "index.html", root: env.WEB_ROOT }));

const server = Bun.serve({ port: env.PORT, fetch: app.fetch });
console.log(`Listening on port ${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.stop();
    await db.$disconnect();
    process.exit(0);
  });
}
