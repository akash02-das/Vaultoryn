import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default("Vaultoryn <no-reply@localhost>"),
  MAIL_OUTBOX: z.string().optional(),
  ALLOWED_SIGNUP_EMAILS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
  PASSWORD_BREACH_CHECK: z.enum(["true", "false"]).default("true"),
  API_DOCS: z.enum(["true", "false"]).optional(),
  /** Off stops the daily exchange-rate download. Tests run with it off. */
  RATES_FETCH: z.enum(["true", "false"]).default("true"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

export const env = schema.parse(process.env);

/** Swagger UI is on in development and off in production unless explicitly enabled. */
export const apiDocsEnabled =
  env.API_DOCS === "true" || (env.API_DOCS !== "false" && env.NODE_ENV !== "production");
