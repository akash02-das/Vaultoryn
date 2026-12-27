import { handle } from "@/lib/api/handler";
import { removeOwnRateContract } from "@/modules/rates/contracts";
import { removeOwnRate } from "@/modules/rates/service";

export const DELETE = handle(removeOwnRateContract, ({ user, params }) =>
  removeOwnRate(user.id, params.id),
);
