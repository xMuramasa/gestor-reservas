import { zValidator } from "@hono/zod-validator";
import type { ErrorCode } from "@shared/errors.ts";
import type { ErrorHandler } from "hono";
import type { ValidationTargets } from "hono/types";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ZodType } from "zod";
import { AppError } from "./errors.ts";

const STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  USER_NOT_FOUND: 404,
  USERNAME_TAKEN: 409,
  INVALID_REQUEST: 400,
  START_IN_PAST: 400,
  END_NOT_AFTER_START: 400,
  REASON_REQUIRED: 400,
  OVERLAP: 409,
  PENDING_RELEASE: 409,
  DISPLACEMENT_REQUIRED: 409,
  ACTION_NOT_ALLOWED: 409,
  IDEMPOTENCY_KEY_REQUIRED: 400,
  IDEMPOTENCY_KEY_REUSED: 422,
  INTERNAL: 500,
};

export const handleError: ErrorHandler = (error, c) => {
  if (error instanceof AppError) {
    return c.json({ error: { code: error.code, ...error.details } }, STATUS[error.code]);
  }
  if ("getResponse" in error && typeof error.getResponse === "function") return error.getResponse();
  console.error(error);
  return c.json({ error: { code: "INTERNAL" } }, STATUS.INTERNAL);
};

export const validate = <T extends ZodType, K extends keyof ValidationTargets>(target: K, schema: T) =>
  zValidator(target, schema, (result) => {
    if (!result.success) {
      const issues = result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
      throw new AppError("INVALID_REQUEST", { issues });
    }
  });
