import Link from "next/link";

export default function RuleNotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-semibold">Recurring rule not found</h1>
      <Link href="/recurring" className="text-primary underline">
        Back to recurring
      </Link>
    </div>
  );
}
