import { handle } from "@/lib/api/handler";
import { archiveAccountContract } from "@/modules/accounts/contracts";
import { setArchived } from "@/modules/accounts/service";

export const POST = handle(archiveAccountContract, ({ user, params }) =>
  setArchived(user.id, params.id, true),
);
