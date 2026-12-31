import { newRule } from "@/components/dialogs/defaults";
import type { Metadata } from "next";
import Link from "next/link";
import { RuleForm } from "@/components/recurring/rule-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/dates";
import { requireVault } from "@/lib/session";
import { formOptions } from "../../transactions/options";

export const metadata: Metadata = { title: "Add recurring rule" };

export default async function NewRulePage() {
  const { user, vault } = await requireVault();
  const options = await formOptions(user.id);

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title="Add recurring rule"
        back={{ href: "/recurring", label: "Back to recurring" }}
      />
      <Card>
        {options.accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            <Link href="/accounts/new" className="text-primary underline">
              Add an account
            </Link>{" "}
            first, so there is somewhere for the money to come from.
          </p>
        ) : (
          <RuleForm
            {...options}
            defaults={newRule(
              todayIn(vault.timezone),
              options.accounts.length === 1 ? options.accounts[0]!.id : "",
            )}
          />
        )}
      </Card>
    </div>
  );
}
