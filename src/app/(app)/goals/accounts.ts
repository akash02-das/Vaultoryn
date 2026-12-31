import { savingChoices } from "@/components/dialogs/defaults";
import { listAccounts } from "@/modules/accounts/service";

export const savingAccounts = async (userId: string, keptId?: string | null) =>
  savingChoices(await listAccounts(userId, { includeArchived: true }), keptId);
