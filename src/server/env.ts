import { z } from "zod";

const envSchema = z.object({
  /** Restricted role: no DDL, and the log is insert-only for it. */
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(8080),
  /** Off by default because the home-network test runs over plain HTTP, where Secure cookies are dropped. */
  COOKIE_SECURE: z.stringbool().default(false),
  WEB_ROOT: z.string().default("./dist/web"),
});

export const loadEnv = () => envSchema.parse(process.env);
