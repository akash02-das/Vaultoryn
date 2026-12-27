import { handle } from "@/lib/api/handler";
import { listOwnRatesContract, setOwnRateContract } from "@/modules/rates/contracts";
import { listOwnRates, setOwnRate } from "@/modules/rates/service";

export const GET = handle(listOwnRatesContract, async ({ user }) => ({
  rates: await listOwnRates(user.id),
}));

export const PUT = handle(setOwnRateContract, ({ user, body }) => setOwnRate(user.id, body));
