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
import { resetSchema } from "./schemas";

export function ResetPasswordForm({ token }: { token?: string }) {
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ password }) => {
    setError(undefined);
    const result = await reachable(
      authClient.resetPassword({ newPassword: password, token: token! }),
    );
    if (result.error) setError(result.error.message ?? "Could not reset the password");
    else setDone(true);
  });

  if (!token) {
    return (
      <Notice tone="error">
        This link is invalid or has expired.{" "}
        <Link href="/forgot-password" className="underline">
          Request a new one
        </Link>
        .
      </Notice>
    );
  }
  if (done) {
    return (
      <Notice tone="info">
        Password changed.{" "}
        <Link href="/sign-in" className="text-primary underline">
          Sign in
        </Link>
        .
      </Notice>
    );
  }
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" disabled={isSubmitting} className="w-full">
        Set new password
      </Button>
    </form>
  );
}
