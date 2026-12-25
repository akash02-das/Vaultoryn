import { handle } from "@/lib/api/handler";
import { archiveCategoryContract } from "@/modules/categories/contracts";
import { archiveCategory } from "@/modules/categories/service";

export const POST = handle(archiveCategoryContract, ({ user, params }) =>
  archiveCategory(user.id, params.id),
);
