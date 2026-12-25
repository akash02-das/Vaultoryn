/**
 * Authentication endpoints the library ships that Vaultoryn does not use. Turning them off keeps
 * the public surface, and therefore Swagger, to what is actually supported.
 */
export const DISABLED_AUTH_PATHS = [
  "/sign-in/social",
  "/link-social",
  "/list-accounts",
  "/unlink-account",
  "/refresh-token",
  "/get-access-token",
  "/account-info",
  "/verify-password",
  "/change-email",
  "/change-password",
  "/update-session",
  "/update-user",
  "/delete-user",
  "/delete-user/callback",
  "/open-api/generate-schema",
  "/reference",
];
