import { handle } from "@/lib/api/handler";
import { skipContract } from "@/modules/recurring/contracts";
import { skipOccurrence } from "@/modules/recurring/service";

export const POST = handle(skipContract, ({ user, params, body }) =>
  skipOccurrence(user.id, params.id, body.dueDate),
);
