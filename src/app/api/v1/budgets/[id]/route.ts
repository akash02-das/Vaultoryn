import { handle } from "@/lib/api/handler";
import { removeBudgetContract } from "@/modules/budgets/contracts";
import { removeBudget } from "@/modules/budgets/service";

export const DELETE = handle(removeBudgetContract, ({ user, params }) =>
  removeBudget(user.id, params.id),
);
