"use client";

import {
  ArrowLeftRight,
  ChartColumn,
  Landmark,
  LayoutDashboard,
  PiggyBank,
  Repeat,
  Settings,
  Target,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
  { label: "Accounts", href: "/accounts", icon: Landmark },
  { label: "Budgets", href: "/budgets", icon: Target },
  { label: "Reports", href: "/reports", icon: ChartColumn },
  // On a phone the bar is full. These are reached from the dashboard, Settings from the header.
  { label: "Goals", href: "/goals", icon: PiggyBank, wideOnly: true },
  { label: "Recurring", href: "/recurring", icon: Repeat, wideOnly: true },
  { label: "Settings", href: "/settings", icon: Settings, wideOnly: true },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      <ul className="flex justify-around md:block md:space-y-1">
        {items.map(({ label, href, icon: Icon, wideOnly }) => (
          <li key={label} title={label} className={wideOnly ? "hidden md:block" : undefined}>
            <Link
              href={href}
              aria-current={pathname.startsWith(href) ? "page" : undefined}
              className="flex flex-col items-center gap-1 rounded-control px-2 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-primary md:flex-row md:justify-center md:gap-3 md:px-3 md:py-2.5 md:text-sm min-[75rem]:justify-start"
            >
              <Icon aria-hidden className="size-5" />
              {/* Icon-only on tablets; the label stays available to screen readers. */}
              <span className="md:sr-only min-[75rem]:not-sr-only">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
