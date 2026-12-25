import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { openAPI } from "better-auth/plugins";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";
import { DISABLED_AUTH_PATHS } from "./auth-paths";
import { db } from "./db";
import * as schema from "./db/schema";
import { env } from "./env";
import { sendMail } from "./mail";

export const auth = betterAuth({
  appName: "Vaultoryn",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  disabledPaths: DISABLED_AUTH_PATHS,
  database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendMail({
        to: user.email,
        subject: "Reset your Vaultoryn password",
        text: `Choose a new password:\n${url}\n\nThe link expires in one hour. If you did not ask for this, ignore this email.`,
      });
    },
    // Sign-up answers the same way for a known address, so tell its owner by email instead.
    onExistingUserSignUp: async ({ user }) => {
      await sendMail({
        to: user.email,
        subject: "You already have a Vaultoryn account",
        text: `Someone tried to register with this address. Sign in or reset your password at ${env.BETTER_AUTH_URL}/sign-in`,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendMail({
        to: user.email,
        subject: "Verify your email for Vaultoryn",
        text: `Confirm your email address:\n${url}`,
      });
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const allowed = env.ALLOWED_SIGNUP_EMAILS;
          if (allowed.length > 0 && !allowed.includes(user.email.toLowerCase())) {
            throw new APIError("FORBIDDEN", { message: "Registration is invite-only for now." });
          }
        },
      },
    },
  },
  // Stored in the database so limits hold across restarts and multiple instances.
  rateLimit: { storage: "database", enabled: env.NODE_ENV === "production" },
  plugins: [
    haveIBeenPwned({ enabled: env.PASSWORD_BREACH_CHECK === "true" }),
    openAPI({ disableDefaultReference: true }), // used to generate the Swagger entries
    nextCookies(), // must stay last
  ],
});
