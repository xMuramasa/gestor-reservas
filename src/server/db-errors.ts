import { Prisma } from "./generated/client.ts";

const EXCLUSION_VIOLATION = "23P01";

/** Prisma has no dedicated error for exclusion constraints, so look for the SQLSTATE it carries from Postgres. */
export function isOverlapViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  return `${error.message} ${JSON.stringify(error.meta ?? {})}`.includes(EXCLUSION_VIOLATION);
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
