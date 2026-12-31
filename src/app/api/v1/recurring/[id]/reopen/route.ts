import { handle } from "@/lib/api/handler";
import { reopenContract } from "@/modules/recurring/contracts";
import { reopenOccurrence } from "@/modules/recurring/service";

export const POST = handle(reopenContract, ({ user, params, body }) =>
  reopenOccurrence(user.id, params.id, body.dueDate),
);
