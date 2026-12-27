import { handle } from "@/lib/api/handler";
import { periodContract } from "@/modules/reports/contracts";
import { getPeriodReport } from "@/modules/reports/service";

export const GET = handle(periodContract, ({ user, query }) => getPeriodReport(user.id, query));
