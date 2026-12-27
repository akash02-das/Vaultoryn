"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { authClient } from "@/lib/auth-client";
import { reachable } from "./reachable";
import { signInSchema } from "./schemas";

export function SignInForm({ linkFailed = false }: { linkFailed?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | undefined>(
    linkFailed
      ? "That verification link is invalid or has expired. Sign in to get a new one."
      : undefined,
  );
  const form = useForm<z.infer<typeof signInSchema>>({ resolver: zodResolver(signInSchema) });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const result = await reachable(
      authClient.signIn.email({ ...values, callbackURL: "/onboarding" }),
    );
    if (!result.error) {
      router.push("/onboarding");
      router.refresh();
      return;
    }
    setError(
      result.error.code === "EMAIL_NOT_VERIFIED"
        ? "Verify your email first. We have sent you a new link."
        : (result.error.message ?? "Could not sign in"),
    );
  });

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" disabled={isSubmitting} className="w-full">
        Sign in
      </Button>
      <p className="flex justify-between text-sm text-muted-foreground">
        <Link href="/forgot-password" className="underline">
          Forgot password?
        </Link>
        <Link href="/sign-up" className="text-primary underline">
          Create account
        </Link>
      </p>
    </form>
  );
}
