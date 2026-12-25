/** A business rule was broken. Services throw this; the API turns it into an HTTP response. */
export class DomainError extends Error {
  constructor(
    readonly kind: "not_found" | "conflict" | "invalid",
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

/** PostgreSQL error code, whether or not Drizzle has wrapped the driver error. */
export function databaseCode(error: unknown): string | undefined {
  const source = (error as { cause?: unknown })?.cause ?? error;
  const code = (source as { code?: unknown })?.code;
  return typeof code === "string" ? code : undefined;
}
