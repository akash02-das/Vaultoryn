import { handle } from "@/lib/api/handler";
import { createRuleContract, listRulesContract } from "@/modules/recurring/contracts";
import { createRule, listRules } from "@/modules/recurring/service";

export const GET = handle(listRulesContract, ({ user }) => listRules(user.id));

export const POST = handle(createRuleContract, ({ user, body }) => createRule(user.id, body));
