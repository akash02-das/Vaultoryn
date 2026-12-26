import { handle } from "@/lib/api/handler";
import { refreshRatesContract } from "@/modules/rates/contracts";
import { refreshRates } from "@/modules/rates/refresh";

export const POST = handle(refreshRatesContract, async ({ user }) => ({
  updated: await refreshRates(user.id, { now: true }),
}));
