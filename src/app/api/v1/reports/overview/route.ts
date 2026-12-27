import { handle } from "@/lib/api/handler";
import { overviewContract } from "@/modules/reports/contracts";
import { getOverview } from "@/modules/reports/service";

export const GET = handle(overviewContract, ({ user, query }) =>
  getOverview(user.id, { months: query.months }),
);
