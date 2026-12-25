import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-4 font-display text-xl font-semibold">Reset your password</h1>
      <ForgotPasswordForm />
    </>
  );
}
