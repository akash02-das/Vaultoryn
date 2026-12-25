"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { apiRequest } from "@/lib/api/client";

export function AddDefaultsButton() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  async function add() {
    setBusy(true);
    setError(undefined);
    const result = await apiRequest("POST", "/api/v1/categories/defaults");
    setBusy(false);
    if (result.ok) startRefresh(() => router.refresh());
    else if (result.status === 401) router.push("/sign-in");
    else setError(result.message);
  }

  return (
    <div className="space-y-2">
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="secondary" disabled={busy || refreshing} onClick={add}>
        Add default categories
      </Button>
      <p className="text-xs text-muted">Adds any you are missing. Your own are not changed.</p>
    </div>
  );
}
