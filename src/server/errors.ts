import type { ContentfulStatusCode } from "hono/utils/http-status";
import { Prisma } from "./generated/client.ts";

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "USER_NOT_FOUND"
  | "USERNAME_TAKEN"
  | "INVALID_REQUEST"
  | "START_IN_PAST"
  | "END_NOT_AFTER_START"
  | "REASON_REQUIRED"
  | "OVERLAP"
  | "PENDING_RELEASE"
  | "DISPLACEMENT_REQUIRED"
  | "ACTION_NOT_ALLOWED"
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "IDEMPOTENCY_KEY_REUSED"
  | "INTERNAL";

export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
  }
}

const EXCLUSION_VIOLATION = "23P01";

/** Prisma has no dedicated error for exclusion constraints, so look for the SQLSTATE it carries from Postgres. */
export function isOverlapViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  return `${error.message} ${JSON.stringify(error.meta ?? {})}`.includes(EXCLUSION_VIOLATION);
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
