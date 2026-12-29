import type { Db } from "./db.ts";
import { isUniqueViolation } from "./db-errors.ts";
import { AppError } from "./errors.ts";
import type { Prisma } from "./generated/client.ts";

/** What the API tells about the person who is signed in. */
export const sessionUserSelect = { id: true, username: true, role: true } satisfies Prisma.UserSelect;

export type SessionUser = Prisma.UserGetPayload<{ select: typeof sessionUserSelect }>;

export async function findUser(db: Db, username: string): Promise<SessionUser> {
  const user = await db.user.findUnique({ where: { username }, select: sessionUserSelect });
  if (!user) throw new AppError("USER_NOT_FOUND");
  return user;
}

export function createUser(db: Db, username: string): Promise<SessionUser> {
  return db
    .$transaction(async (tx) => {
      const user = await tx.user.create({ data: { username }, select: sessionUserSelect });
      await tx.logEntry.create({ data: { action: "USER_CREATED", actorId: user.id } });
      return user;
    })
    .catch((error) => {
      throw isUniqueViolation(error) ? new AppError("USERNAME_TAKEN") : error;
    });
}
