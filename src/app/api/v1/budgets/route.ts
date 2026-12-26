import { handle } from "@/lib/api/handler";
import { listBudgetsContract, setBudgetContract } from "@/modules/budgets/contracts";
import { getBudgets, setBudget } from "@/modules/budgets/service";

export const GET = handle(listBudgetsContract, ({ user, query }) =>
  getBudgets(user.id, query.month),
);

export const PUT = handle(setBudgetContract, ({ user, body }) => setBudget(user.id, body));
