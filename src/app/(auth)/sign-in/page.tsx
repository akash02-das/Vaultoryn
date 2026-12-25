import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  if (await getSession()) redirect("/dashboard");
  const { notice } = await searchParams;

  return (
    <>
      <h1 className="mb-4 font-display text-xl font-semibold">Welcome back</h1>
      <SignInForm linkFailed={notice === "link"} />
    </>
  );
}
