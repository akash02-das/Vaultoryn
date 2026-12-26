import Link from "next/link";

export default function AccountNotFound() {
  return (
    <div className="space-y-3">
      <h1 className="font-display text-2xl font-semibold">Account not found</h1>
      <p className="text-sm text-muted-foreground">It may have been deleted.</p>
      <Link href="/accounts" className="text-sm text-primary underline">
        Back to accounts
      </Link>
    </div>
  );
}
