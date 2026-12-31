import Link from "next/link";

export default function GoalNotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-semibold">Goal not found</h1>
      <Link href="/goals" className="text-primary underline">
        Back to goals
      </Link>
    </div>
  );
}
