import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <h1 className="mb-4 font-display text-xl font-semibold">Welcome back</h1>
      <SignInForm />
    </>
  );
}
