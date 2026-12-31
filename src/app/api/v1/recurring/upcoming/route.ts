import { handle } from "@/lib/api/handler";
import { upcomingContract } from "@/modules/recurring/contracts";
import { upcoming } from "@/modules/recurring/service";

export const GET = handle(upcomingContract, ({ user, query }) => upcoming(user.id, query.days));
