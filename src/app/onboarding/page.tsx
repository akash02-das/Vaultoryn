import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { Card } from "@/components/ui/card";
import { getSession } from "@/lib/session";
import { getVault } from "@/modules/vaults/service";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your vault" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Verification links land here; a bad one arrives with `error` and no session.
  const session = await getSession();
  if (!session) redirect((await searchParams).error ? "/sign-in?notice=link" : "/sign-in");
  const { user } = session;
  if (await getVault(user.id)) redirect("/dashboard");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-4">
      <div className="text-center">
        <Brand />
      </div>
      <Card>
        <h1 className="mb-4 font-display text-xl font-semibold">Set up your vault</h1>
        <OnboardingForm />
      </Card>
    </main>
  );
}
