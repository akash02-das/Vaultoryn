"use client";

import { ArrowLeftRight, Landmark, LayoutDashboard, PiggyBank, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Entries without an href are not built yet.
const items = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
  { label: "Accounts", href: "/accounts", icon: Landmark },
  { label: "Budgets", icon: PiggyBank },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      <ul className="flex justify-around md:block md:space-y-1">
        {items.map(({ label, href, icon: Icon }) => {
          const style =
            "flex flex-col items-center gap-1 rounded-control px-2 py-2 text-xs md:flex-row md:justify-center md:gap-3 md:px-3 md:text-sm min-[75rem]:justify-start";
          const content = (
            <>
              <Icon aria-hidden className="size-5" />
              {/* Icon-only on tablets; the label stays available to screen readers. */}
              <span className="md:sr-only min-[75rem]:not-sr-only">{label}</span>
            </>
          );
          return (
            <li key={label} title={label}>
              {href ? (
                <Link
                  href={href}
                  aria-current={pathname.startsWith(href) ? "page" : undefined}
                  className={`${style} text-muted hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-primary`}
                >
                  {content}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  title="Coming in the next phase"
                  className={`${style} text-muted opacity-50`}
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
