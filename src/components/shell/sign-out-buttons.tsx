"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { reachable } from "@/components/auth/reachable";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({ everywhere = false }: { everywhere?: boolean }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setFailed(false);
    if (everywhere) {
      const revoked = await reachable(authClient.revokeSessions());
      if (revoked.error) return setFailed(true);
    }
    const result = await reachable(authClient.signOut());
    // After revoking every session there may be nothing left to sign out of.
    if (result.error && !everywhere) return setFailed(true);
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <>
      <Button variant={everywhere ? "secondary" : "ghost"} onClick={signOut}>
        {everywhere ? "Sign out on all devices" : "Sign out"}
      </Button>
      {failed && (
        <span role="alert" className="text-sm text-expense">
          Could not sign out. Try again.
        </span>
      )}
    </>
  );
}
