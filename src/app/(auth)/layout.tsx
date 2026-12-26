import { ChartColumn, Coins, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { Card } from "@/components/ui/card";

const points = [
  { icon: ShieldCheck, text: "A private vault that only you can open" },
  { icon: Coins, text: "Taka, rupees, dollars and more, kept as they were paid" },
  { icon: ChartColumn, text: "See where your money comes from and where it goes" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-2">
      <div className="hidden flex-col justify-center gap-10 bg-linear-to-br from-(--hero-from) to-(--hero-to) p-16 text-white lg:flex">
        <p className="max-w-md font-display text-4xl leading-tight font-semibold">
          Your financial world, in one vault.
        </p>
        <ul className="space-y-5">
          {points.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-white/15">
                <Icon aria-hidden className="size-5" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-4">
        <div className="space-y-2 text-center">
          <Brand />
          <p className="text-sm text-muted-foreground lg:hidden">
            Your financial world, in one vault.
          </p>
        </div>
        <Card>{children}</Card>
      </div>
    </main>
  );
}
