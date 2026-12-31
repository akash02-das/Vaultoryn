import { handle } from "@/lib/api/handler";
import { confirmContract } from "@/modules/recurring/contracts";
import { confirmOccurrence } from "@/modules/recurring/service";

export const POST = handle(confirmContract, ({ user, params, body }) =>
  confirmOccurrence(user.id, params.id, body),
);
