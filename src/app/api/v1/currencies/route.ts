import { handle } from "@/lib/api/handler";
import { CURRENCIES, CURRENCY_CODES } from "@/lib/money/currencies";
import { listCurrencies } from "@/modules/vaults/contracts";

export const GET = handle(listCurrencies, async () => ({
  currencies: CURRENCY_CODES.map((code) => ({ code, ...CURRENCIES[code] })),
}));
