import { handle } from "@/lib/api/handler";
import { listRatesContract } from "@/modules/rates/contracts";
import { listRates } from "@/modules/rates/service";

export const GET = handle(listRatesContract, ({ user, query }) => listRates(user.id, query.date));
