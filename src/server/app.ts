import {
  boardQuerySchema,
  cancelSchema,
  createReservationSchema,
  createResourceSchema,
  extendSchema,
  idSchema,
  logQuerySchema,
  usernameSchema,
} from "@shared/schemas.ts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { type AppContext, createAuth } from "./auth.ts";
import { loadBoard } from "./board.ts";
import type { Db } from "./db.ts";
import { AppError } from "./errors.ts";
import { handleError, validate } from "./http.ts";
import { loadLog } from "./log.ts";
import { createReservations } from "./reservations.ts";
import { createResource } from "./resources.ts";
import { createUser, findUser } from "./users.ts";

/** The routes: what each one accepts, who may call it and what it answers. The work happens in the other modules. */
export function createApp(db: Db, options: { secureCookie: boolean }) {
  const auth = createAuth(db, options);
  const reservations = createReservations(db);

  const api = new Hono<AppContext>()
    .get("/health", async (c) => {
      await db.$queryRaw`SELECT 1`;
      return c.json({ ok: true });
    })
    .post("/session", validate("json", usernameSchema), async (c) => {
      const user = await findUser(db, c.req.valid("json").username);
      await auth.signIn(c, user.id);
      return c.json(user);
    })
    .post("/users", validate("json", usernameSchema), async (c) => {
      const user = await createUser(db, c.req.valid("json").username);
      await auth.signIn(c, user.id);
      return c.json(user, 201);
    })
    .delete("/session", async (c) => {
      await auth.signOut(c);
      return c.body(null, 204);
    })
    // Everything below needs a session.
    .use(auth.requireUser)
    .get("/me", (c) => c.json(c.get("viewer")))
    .get("/board", validate("query", boardQuerySchema), async (c) => {
      const { from, to } = c.req.valid("query");
      return c.json(await loadBoard(db, { startsAt: from, endsAt: to }));
    })
    .post("/resources", validate("json", createResourceSchema), async (c) =>
      c.json(await createResource(db, c.get("viewer"), c.req.valid("json")), 201),
    )
    .post("/reservations", validate("json", createReservationSchema), async (c) => {
      const key = c.req.header("Idempotency-Key")?.trim();
      if (!key || key.length > 100) throw new AppError("IDEMPOTENCY_KEY_REQUIRED");
      const { reservation, replayed } = await reservations.create(c.get("viewer"), c.req.valid("json"), key);
      if (replayed) c.header("Idempotent-Replayed", "true");
      return c.json(reservation, replayed ? 200 : 201);
    })
    .post(
      "/reservations/:id/cancel",
      validate("param", idSchema),
      validate("json", cancelSchema),
      async (c) =>
        c.json(
          await reservations.cancel(c.get("viewer"), c.req.valid("param").id, c.req.valid("json").reason),
        ),
    )
    .post("/reservations/:id/finish", validate("param", idSchema), async (c) =>
      c.json(await reservations.finish(c.get("viewer"), c.req.valid("param").id)),
    )
    .post(
      "/reservations/:id/extend",
      validate("param", idSchema),
      validate("json", extendSchema),
      async (c) =>
        c.json(await reservations.extend(c.get("viewer"), c.req.valid("param").id, c.req.valid("json"))),
    )
    .post("/reservations/:id/release", validate("param", idSchema), async (c) =>
      c.json(await reservations.release(c.get("viewer"), c.req.valid("param").id)),
    )
    .get("/log", auth.requireAdmin, validate("query", logQuerySchema), async (c) =>
      c.json(await loadLog(db, c.req.valid("query"))),
    );

  return new Hono()
    .use(
      secureHeaders({
        // Only meaningful over https, like the Secure cookie.
        strictTransportSecurity: options.secureCookie,
        crossOriginOpenerPolicy: options.secureCookie,
        contentSecurityPolicy: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", "data:"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          frameAncestors: ["'none'"],
        },
      }),
    )
    .use("/api/*", bodyLimit({ maxSize: 64 * 1024 }))
    .route("/api", api)
    .notFound((c) => c.json({ error: { code: "NOT_FOUND" } }, 404))
    .onError(handleError);
}
