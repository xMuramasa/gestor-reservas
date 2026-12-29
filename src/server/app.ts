import { zValidator } from "@hono/zod-validator";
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
import type { ValidationTargets } from "hono/types";
import type { ZodType } from "zod";
import { type AppContext, createAuth } from "./auth.ts";
import { loadBoard } from "./board.ts";
import type { Db } from "./db.ts";
import { AppError, isUniqueViolation } from "./errors.ts";
import { createReservations } from "./reservations.ts";

const LOG_PAGE = 100;

const validate = <T extends ZodType, K extends keyof ValidationTargets>(target: K, schema: T) =>
  zValidator(target, schema, (result) => {
    if (!result.success) {
      const issues = result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
      throw new AppError(400, "INVALID_REQUEST", { issues });
    }
  });

export function createApp(db: Db, options: { secureCookie: boolean }) {
  const auth = createAuth(db, options);
  const reservations = createReservations(db);

  const api = new Hono<AppContext>()
    .get("/health", async (c) => {
      await db.$queryRaw`SELECT 1`;
      return c.json({ ok: true });
    })
    .post("/session", validate("json", usernameSchema), async (c) => {
      const user = await db.user.findUnique({ where: { username: c.req.valid("json").username } });
      if (!user) throw new AppError(404, "USER_NOT_FOUND");
      await auth.signIn(c, user.id);
      return c.json({ id: user.id, username: user.username, role: user.role });
    })
    .post("/users", validate("json", usernameSchema), async (c) => {
      const { username } = c.req.valid("json");
      const user = await db
        .$transaction(async (tx) => {
          const created = await tx.user.create({ data: { username } });
          await tx.logEntry.create({ data: { action: "USER_CREATED", actorId: created.id } });
          return created;
        })
        .catch((error) => {
          throw isUniqueViolation(error) ? new AppError(409, "USERNAME_TAKEN") : error;
        });
      await auth.signIn(c, user.id);
      return c.json({ id: user.id, username: user.username, role: user.role }, 201);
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
      return c.json(await loadBoard(db, from, to));
    })
    .post("/resources", validate("json", createResourceSchema), async (c) => {
      const input = c.req.valid("json");
      const resource = await db.$transaction(async (tx) => {
        const created = await tx.resource.create({ data: input });
        await tx.logEntry.create({
          data: { action: "RESOURCE_CREATED", actorId: c.get("viewer").id, resourceId: created.id },
        });
        return created;
      });
      return c.json(resource, 201);
    })
    .post("/reservations", validate("json", createReservationSchema), async (c) => {
      const key = c.req.header("Idempotency-Key")?.trim();
      if (!key || key.length > 100) throw new AppError(400, "IDEMPOTENCY_KEY_REQUIRED");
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
    .get("/log", auth.requireAdmin, validate("query", logQuerySchema), async (c) => {
      const { filter, before } = c.req.valid("query");
      const entries = await db.logEntry.findMany({
        where: {
          ...(filter === "rejected" ? { action: "RESERVATION_REJECTED" } : {}),
          ...(filter === "actions" ? { action: { not: "RESERVATION_REJECTED" } } : {}),
          // Ids are UUIDv7, so ordering by id is ordering by time.
          ...(before ? { id: { lt: before } } : {}),
        },
        orderBy: { id: "desc" },
        take: LOG_PAGE,
        include: {
          actor: { select: { username: true } },
          resource: { select: { name: true, metadata: true } },
          reservation: { select: { kind: true } },
        },
      });
      return c.json({ entries, nextBefore: entries.length === LOG_PAGE ? entries.at(-1)?.id : null });
    });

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
    .onError((error, c) => {
      if (error instanceof AppError) {
        return c.json({ error: { code: error.code, ...error.details } }, error.status);
      }
      if ("getResponse" in error && typeof error.getResponse === "function") return error.getResponse();
      console.error(error);
      return c.json({ error: { code: "INTERNAL" } }, 500);
    });
}
