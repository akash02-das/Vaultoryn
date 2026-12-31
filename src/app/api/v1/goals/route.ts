import { handle } from "@/lib/api/handler";
import { createGoalContract, listGoalsContract } from "@/modules/goals/contracts";
import { createGoal, listGoals } from "@/modules/goals/service";

export const GET = handle(listGoalsContract, ({ user, query }) =>
  listGoals(user.id, query.includeArchived === "true"),
);

export const POST = handle(createGoalContract, ({ user, body }) => createGoal(user.id, body));
