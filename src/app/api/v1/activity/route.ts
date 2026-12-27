import { handle } from "@/lib/api/handler";
import { listActivity } from "@/modules/transactions/activity";
import { listActivityContract } from "@/modules/transactions/activity-contracts";

export const GET = handle(listActivityContract, ({ user, query }) => listActivity(user.id, query));
