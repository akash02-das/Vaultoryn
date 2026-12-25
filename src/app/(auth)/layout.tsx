import { Brand } from "@/components/brand";
import { Card } from "@/components/ui/card";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-4">
      <div className="space-y-1 text-center">
        <Brand />
        <p className="text-sm text-muted">Your financial world, in one vault.</p>
      </div>
      <Card>{children}</Card>
    </main>
  );
}
