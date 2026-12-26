import { handle } from "@/lib/api/handler";
import { copyBudgetsContract } from "@/modules/budgets/contracts";
import { copyBudgets } from "@/modules/budgets/service";

export const POST = handle(copyBudgetsContract, ({ user, body }) => copyBudgets(user.id, body));
