import { handle } from "@/lib/api/handler";
import { changeCategory } from "@/modules/transactions/activity";
import { bulkCategoryContract } from "@/modules/transactions/activity-contracts";

export const POST = handle(bulkCategoryContract, ({ user, body }) => changeCategory(user.id, body));
