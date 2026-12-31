import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { GoalForm } from "@/components/goals/goal-form";
import { GoalProgress } from "@/components/goals/goal-progress";
import { ArchiveActions } from "@/components/ui/archive-actions";
import { Panel } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { requireVault } from "@/lib/session";
import { getGoal } from "@/modules/goals/service";
import { savingAccounts } from "../accounts";

export const metadata: Metadata = { title: "Savings goal" };

export default async function GoalPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, vault } = await requireVault();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const goal = await getGoal(user.id, id.data).catch((error: unknown) => {
    if (error instanceof DomainError && error.kind === "not_found") notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title={goal.name}
        description={goal.archived ? "Archived" : undefined}
        back={{ href: "/goals", label: "Back to goals" }}
      />
      <GoalProgress id={goal.id} numberFormat={vault.numberFormat} />
      <Panel title="Details">
        <GoalForm
          accounts={await savingAccounts(user.id, goal.accountId)}
          today={todayIn(vault.timezone)}
          goalId={goal.id}
          defaults={{
            name: goal.name,
            targetAmount: goal.targetAmount,
            currency: goal.currency,
            targetDate: goal.targetDate ?? "",
            accountId: goal.accountId ?? "",
            notes: goal.notes ?? "",
          }}
        />
      </Panel>
      <ArchiveActions
        path={`/api/v1/goals/${goal.id}`}
        listHref="/goals"
        noun="goal"
        archived={goal.archived}
        archiveMessage="It leaves the list and the monthly total. You can restore it."
        deleteMessage="The goal and its entries are removed. Accounts and transactions are not touched."
      />
    </div>
  );
}
