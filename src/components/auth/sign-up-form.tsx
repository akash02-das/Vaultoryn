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
import { signUpSchema } from "./schemas";

export function SignUpForm() {
  const [error, setError] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const form = useForm<z.infer<typeof signUpSchema>>({ resolver: zodResolver(signUpSchema) });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const result = await reachable(
      authClient.signUp.email({ ...values, callbackURL: "/onboarding" }),
    );
    if (result.error) setError(result.error.message ?? "Could not create the account");
    else setSentTo(values.email);
  });

  if (sentTo) {
    return (
      <Notice tone="info">
        Check {sentTo} for a verification link. Open it to finish setting up your vault.
      </Notice>
    );
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <Input
        label="Name"
        autoComplete="name"
        error={errors.name?.message}
        {...form.register("name")}
      />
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
        autoComplete="new-password"
        hint="At least 10 characters"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" disabled={isSubmitting} className="w-full">
        Create account
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already registered?{" "}
        <Link href="/sign-in" className="text-primary underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
