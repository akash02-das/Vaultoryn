"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card aria-busy className="space-y-4">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </Card>
  );
}

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <Notice tone="error">Could not load this. Check your connection.</Notice>
      <Button variant="secondary" onClick={retry}>
        Try again
      </Button>
    </Card>
  );
}
