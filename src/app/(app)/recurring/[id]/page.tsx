import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { RuleForm } from "@/components/recurring/rule-form";
import { RuleHistory } from "@/components/recurring/rule-history";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { DomainError } from "@/lib/errors";
import { requireVault } from "@/lib/session";
import { getRule } from "@/modules/recurring/service";
import { formOptions } from "../../transactions/options";

export const metadata: Metadata = { title: "Recurring rule" };

export default async function RulePage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireVault();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const rule = await getRule(user.id, id.data).catch((error: unknown) => {
    if (error instanceof DomainError && error.kind === "not_found") notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader title={rule.name} back={{ href: "/recurring", label: "Back to recurring" }} />
      <Card>
        <RuleForm
          {...await formOptions(user.id, {
            accountIds: [rule.accountId, rule.toAccountId ?? ""],
            categoryId: rule.categoryId ?? rule.feeCategoryId,
          })}
          ruleId={rule.id}
          defaults={{
            name: rule.name,
            type: rule.type,
            accountId: rule.accountId,
            toAccountId: rule.toAccountId ?? "",
            categoryId: rule.categoryId ?? "",
            amount: rule.amount,
            receivedAmount: rule.receivedAmount ?? "",
            feeAmount: rule.feeAmount ?? "",
            feeCategoryId: rule.feeCategoryId ?? "",
            payee: rule.payee ?? "",
            notes: rule.notes ?? "",
            frequency: rule.frequency,
            interval: String(rule.interval),
            startDate: rule.startDate,
            endDate: rule.endDate ?? "",
            autoPost: rule.autoPost,
          }}
        />
      </Card>
      <RuleHistory ruleId={rule.id} occurrences={rule.occurrences} />
    </div>
  );
}
