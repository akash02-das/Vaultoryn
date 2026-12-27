"use client";

import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RequestError } from "@/lib/api/hooks";

/**
 * Lives inside the signed-in layout, keyed by user: signing out unmounts it, so one person's
 * cached figures can never be shown to the next.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
        queryCache: new QueryCache({
          onError: (error) => {
            if (error instanceof RequestError && error.status === 401) router.push("/sign-in");
          },
        }),
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
