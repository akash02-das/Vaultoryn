import { handle } from "@/lib/api/handler";
import {
  deleteRuleContract,
  getRuleContract,
  replaceRuleContract,
} from "@/modules/recurring/contracts";
import { deleteRule, getRule, replaceRule } from "@/modules/recurring/service";

export const GET = handle(getRuleContract, ({ user, params }) => getRule(user.id, params.id));

export const PUT = handle(replaceRuleContract, ({ user, params, body }) =>
  replaceRule(user.id, params.id, body),
);

export const DELETE = handle(deleteRuleContract, ({ user, params }) =>
  deleteRule(user.id, params.id),
);
