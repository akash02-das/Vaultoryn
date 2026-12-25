import { ApiError } from "@/lib/api/errors";
import { handle } from "@/lib/api/handler";
import { databaseCode } from "@/lib/errors";
import {
  createVaultContract,
  getVaultContract,
  updateVaultContract,
} from "@/modules/vaults/contracts";
import { createVault, getVault, updateVault } from "@/modules/vaults/service";

const notFound = () => new ApiError(404, "VAULT_NOT_FOUND", "Create your vault first");
const exists = () => new ApiError(409, "VAULT_EXISTS", "You already have a vault");

export const GET = handle(getVaultContract, async ({ user }) => {
  const vault = await getVault(user.id);
  if (!vault) throw notFound();
  return vault;
});

export const POST = handle(createVaultContract, async ({ user, body }) => {
  if (await getVault(user.id)) throw exists();
  try {
    await createVault(user.id, body);
  } catch (error) {
    // Two simultaneous requests: the unique index lets only one through.
    if (databaseCode(error) === "23505") throw exists();
    throw error;
  }
  return getVault(user.id);
});

export const PATCH = handle(updateVaultContract, async ({ user, body }) => {
  const vault = await updateVault(user.id, body);
  if (!vault) throw notFound();
  return vault;
});
