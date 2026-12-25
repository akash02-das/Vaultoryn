"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { authClient } from "@/lib/auth-client";
import { reachable } from "./reachable";
import { forgotSchema } from "./schemas";

export function ForgotPasswordForm() {
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const form = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema) });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ email }) => {
    setError(undefined);
    const result = await reachable(
      authClient.requestPasswordReset({ email, redirectTo: "/reset-password" }),
    );
    if (result.error) setError(result.error.message ?? "Could not send the link");
    else setSent(true);
  });

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      {sent ? (
        <Notice tone="info">If that address has an account, a reset link is on its way.</Notice>
      ) : (
        <>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...form.register("email")}
          />
          <Button type="submit" disabled={isSubmitting} className="w-full">
            Send reset link
          </Button>
        </>
      )}
      <p className="text-center text-sm">
        <Link href="/sign-in" className="text-primary underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
