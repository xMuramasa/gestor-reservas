import { z } from "zod";
import { needsReason, RESERVATION_KINDS } from "./rules.ts";

const USERNAME_PATTERN = /^[\p{L}\d._-]{2,30}$/u;

/** The API enforces them, and the forms stop typing at the same length. */
export const MAX_LENGTH = { name: 80, category: 40, fieldLabel: 30, fieldValue: 80, reason: 200 } as const;
export const MAX_METADATA_FIELDS = 12;

const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const reason = z.string().trim().max(MAX_LENGTH.reason);

export const usernameSchema = z.object({
  username: z.string().trim().toLowerCase().regex(USERNAME_PATTERN),
});

const fieldSchema = z.object({
  label: z.string().trim().min(1).max(MAX_LENGTH.fieldLabel),
  value: z.string().trim().min(1).max(MAX_LENGTH.fieldValue),
});

/** What people look at to recognise an item. Ordered: the first fields are the ones shown next to the name. */
const metadataSchema = z
  .array(fieldSchema)
  .max(MAX_METADATA_FIELDS)
  .refine((fields) => new Set(fields.map((f) => f.label.toLowerCase())).size === fields.length, {
    message: "labels must not repeat",
  });

export type Metadata = z.output<typeof metadataSchema>;

export const createResourceSchema = z.object({
  name: z.string().trim().min(2).max(MAX_LENGTH.name),
  category: z.string().trim().min(2).max(MAX_LENGTH.category),
  metadata: metadataSchema.default([]),
});

export const createReservationSchema = z
  .object({
    resourceId: z.uuid(),
    kind: z.enum(RESERVATION_KINDS),
    /** null means "from now", stamped by the server so a wrong device clock does not matter. */
    startsAt: instant.nullable(),
    endsAt: instant,
    reason: reason.optional(),
    /** Admin maintenance only: the exact reservations the admin saw and agreed to displace. */
    displace: z.array(z.uuid()).optional(),
  })
  .refine((v) => v.startsAt === null || v.endsAt > v.startsAt, {
    path: ["endsAt"],
    message: "endsAt must be after startsAt",
  })
  .refine((v) => !needsReason(v.kind) || Boolean(v.reason), {
    path: ["reason"],
    message: "maintenance needs a reason",
  });

export const idSchema = z.object({ id: z.uuid() });

export const cancelSchema = z.object({ reason: reason.optional() });

export const extendSchema = z.object({
  endsAt: instant,
  reason: reason.optional(),
  displace: z.array(z.uuid()).optional(),
});

export const boardQuerySchema = z
  .object({ from: instant, to: instant })
  .refine((v) => v.to > v.from, { path: ["to"], message: "to must be after from" })
  .refine((v) => v.to.getTime() - v.from.getTime() <= 62 * 86_400_000, {
    path: ["to"],
    message: "range is limited to 62 days",
  });

export const logQuerySchema = z.object({
  filter: z.enum(["all", "actions", "rejected"]).default("all"),
  before: z.uuid().optional(),
});

export type CreateResource = z.output<typeof createResourceSchema>;
export type LogQuery = z.output<typeof logQuerySchema>;
export type CreateReservation = z.output<typeof createReservationSchema>;
export type CreateReservationInput = z.input<typeof createReservationSchema>;
export type ExtendInput = z.output<typeof extendSchema>;
