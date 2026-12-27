import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export function PageHeader(props: {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <header className="space-y-2">
      {props.back && (
        <Link
          href={props.back.href}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {props.back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold tracking-tight break-words sm:text-3xl">
            {props.title}
          </h1>
          {props.description && (
            <p className="text-sm text-muted-foreground">{props.description}</p>
          )}
        </div>
        {props.children}
      </div>
    </header>
  );
}
