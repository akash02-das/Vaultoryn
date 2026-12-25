import { handle } from "@/lib/api/handler";
import { restoreAccountContract } from "@/modules/accounts/contracts";
import { setArchived } from "@/modules/accounts/service";

export const POST = handle(restoreAccountContract, ({ user, params }) =>
  setArchived(user.id, params.id, false),
);
