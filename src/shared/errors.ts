/** Every way a request can fail. The API gives each one a status, and the UI a message. */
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

/** The refusals the log keeps: the item was taken. Mistakes in the request itself are not recorded. */
const REJECTION_CODES = ["OVERLAP", "PENDING_RELEASE"] as const satisfies ErrorCode[];
export type RejectionCode = (typeof REJECTION_CODES)[number];

export const isRejection = (code: string | null): code is RejectionCode =>
  REJECTION_CODES.some((rejection) => rejection === code);
