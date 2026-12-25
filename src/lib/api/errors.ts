import { z } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
  }),
});

/** PostgreSQL error code, whether or not Drizzle has wrapped the driver error. */
export function databaseCode(error: unknown): string | undefined {
  const source = (error as { cause?: unknown })?.cause ?? error;
  const code = (source as { code?: unknown })?.code;
  return typeof code === "string" ? code : undefined;
}
