import { z } from "zod";

export const email = z.email("Enter a valid email address");
export const newPassword = z.string().min(10, "Use at least 10 characters").max(128);

export const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password") });
export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  email,
  password: newPassword,
});
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ password: newPassword });
