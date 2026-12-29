import { createHash, randomBytes } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Db } from "./db.ts";
import { AppError } from "./errors.ts";
import { type SessionUser, sessionUserSelect } from "./users.ts";

const COOKIE = "sid";
const SESSION_MS = 7 * 24 * 3_600_000;

export type AppContext = { Variables: { viewer: SessionUser } };

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Username only: this identifies people for the test, it does not authenticate them. See README, "Alcance". */
export function createAuth(db: Db, options: { secureCookie: boolean }) {
  const signIn = async (c: Context, userId: string) => {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_MS);
    await db.session.create({ data: { tokenHash: hash(token), userId, expiresAt } });
    setCookie(c, COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: options.secureCookie,
      path: "/",
      expires: expiresAt,
    });
  };

  const signOut = async (c: Context) => {
    const token = getCookie(c, COOKIE);
    if (token) await db.session.deleteMany({ where: { tokenHash: hash(token) } });
    deleteCookie(c, COOKIE, { path: "/" });
  };

  const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
    const token = getCookie(c, COOKIE);
    const session = token
      ? await db.session.findUnique({
          where: { tokenHash: hash(token), expiresAt: { gt: new Date() } },
          select: { user: { select: sessionUserSelect } },
        })
      : null;
    if (!session) throw new AppError("UNAUTHENTICATED");
    c.set("viewer", session.user);
    await next();
  };

  const requireAdmin: MiddlewareHandler<AppContext> = async (c, next) => {
    if (c.get("viewer").role !== "ADMIN") throw new AppError("FORBIDDEN");
    await next();
  };

  return { signIn, signOut, requireUser, requireAdmin };
}
