import Link from "next/link";

export default function TransactionNotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-semibold">Transaction not found</h1>
      <Link href="/transactions" className="text-primary underline">
        Back to transactions
      </Link>
    </div>
  );
}
