import { handle } from "@/lib/api/handler";
import { runContract } from "@/modules/recurring/contracts";
import { runRecurring } from "@/modules/recurring/service";

export const POST = handle(runContract, ({ user }) => runRecurring(user.id));
