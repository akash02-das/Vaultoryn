import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="mb-4 font-display text-xl font-semibold">Create your vault</h1>
      <SignUpForm />
    </>
  );
}
