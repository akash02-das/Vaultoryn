import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Create account" };

export default async function SignUpPage() {
  if (await getSession()) redirect("/dashboard");
  return (
    <>
      <h1 className="mb-4 font-display text-xl font-semibold">Create your vault</h1>
      <SignUpForm />
    </>
  );
}
