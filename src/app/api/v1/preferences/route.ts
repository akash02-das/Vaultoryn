import { handle } from "@/lib/api/handler";
import { getPreferencesContract, updatePreferencesContract } from "@/modules/vaults/contracts";
import { getPreferences, updatePreferences } from "@/modules/vaults/service";

export const GET = handle(getPreferencesContract, ({ user }) => getPreferences(user.id));

export const PATCH = handle(updatePreferencesContract, ({ user, body }) =>
  updatePreferences(user.id, body),
);
