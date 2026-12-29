import type { ErrorCode } from "@shared/errors.ts";

/** A request that cannot be fulfilled. It knows nothing about HTTP: http.ts gives each code its status. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
  }
}
