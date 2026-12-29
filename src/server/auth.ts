import { createHash, randomBytes } from "node:crypto";
import type { Role } from "@shared/rules.ts";
import type { MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Db } from "./db.ts";
import { AppError } from "./errors.ts";

const COOKIE = "sid";
const SESSION_DAYS = 7;

export interface Viewer {
  id: string;
  username: string;
  role: Role;
}

export type AppContext = { Variables: { viewer: Viewer } };

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Username only: this identifies people for the test, it does not authenticate them. See README, "Alcance". */
export function createAuth(db: Db, options: { secureCookie: boolean }) {
  const signIn = async (c: Parameters<MiddlewareHandler>[0], userId: string) => {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
    await db.session.create({ data: { tokenHash: hash(token), userId, expiresAt } });
    setCookie(c, COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: options.secureCookie,
      path: "/",
      expires: expiresAt,
    });
  };

  const signOut = async (c: Parameters<MiddlewareHandler>[0]) => {
    const token = getCookie(c, COOKIE);
    if (token) await db.session.deleteMany({ where: { tokenHash: hash(token) } });
    deleteCookie(c, COOKIE, { path: "/" });
  };

  const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
    const token = getCookie(c, COOKIE);
    const session = token
      ? await db.session.findUnique({
          where: { tokenHash: hash(token), expiresAt: { gt: new Date() } },
          select: { user: { select: { id: true, username: true, role: true } } },
        })
      : null;
    if (!session) throw new AppError(401, "UNAUTHENTICATED");
    c.set("viewer", session.user);
    await next();
  };

  const requireAdmin: MiddlewareHandler<AppContext> = async (c, next) => {
    if (c.get("viewer").role !== "ADMIN") throw new AppError(403, "FORBIDDEN");
    await next();
  };

  return { signIn, signOut, requireUser, requireAdmin };
}
