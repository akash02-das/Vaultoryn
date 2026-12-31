import { Pencil } from "lucide-react";
import { EditRule } from "@/components/dialogs/content";
import { describeSchedule } from "@/components/recurring/describe";
import { DialogButton } from "@/components/ui/form-dialog";
import { Money } from "@/components/ui/money";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { RuleHistory } from "@/components/recurring/rule-history";
import { PageHeader } from "@/components/ui/page-header";
import { DomainError } from "@/lib/errors";
import { requireVault } from "@/lib/session";
import { getRule } from "@/modules/recurring/service";

export const metadata: Metadata = { title: "Recurring rule" };

export default async function RulePage({ params }: { params: Promise<{ id: string }> }) {
  const { user, vault } = await requireVault();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const rule = await getRule(user.id, id.data).catch((error: unknown) => {
    if (error instanceof DomainError && error.kind === "not_found") notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader title={rule.name} back={{ href: "/recurring", label: "Back to recurring" }}>
        <DialogButton
          dialog={{
            title: "Edit rule",
            content: (
              <EditRule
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
            ),
          }}
        >
          <Pencil aria-hidden />
          Edit
        </DialogButton>
      </PageHeader>
      <p className="text-sm text-muted-foreground">
        <Money value={rule.amount} currency={rule.currency} numberFormat={vault.numberFormat} />
        {" · "}
        {describeSchedule(rule)}
        {rule.autoPost && " · Automatic"}
      </p>
      <RuleHistory ruleId={rule.id} occurrences={rule.occurrences} />
    </div>
  );
}
