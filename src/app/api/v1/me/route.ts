import { handle } from "@/lib/api/handler";
import { getMe } from "@/modules/vaults/contracts";
import { getVault } from "@/modules/vaults/service";

export const GET = handle(getMe, async ({ user }) => ({
  ...user,
  hasVault: (await getVault(user.id)) !== null,
}));
