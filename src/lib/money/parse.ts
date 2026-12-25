import { CURRENCIES, type CurrencyCode } from "./currencies";

const MAX_MINOR = 9_223_372_036_854_775_807n; // PostgreSQL bigint
const BENGALI_ZERO = 0x09e6;

// Commas are accepted only as real grouping, so "1,5" is rejected rather than read as 15.
const PLAIN = /^\d+$/;
const INTERNATIONAL = /^\d{1,3}(,\d{3})+$/;
const SOUTH_ASIAN = /^\d{1,2}(,\d{2})*,\d{3}$/;

export type ParseResult = { ok: true; minor: bigint } | { ok: false; error: string };

export function parseAmount(input: string, currency: CurrencyCode): ParseResult {
  const { decimals } = CURRENCIES[currency];
  const text = input
    .trim()
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - BENGALI_ZERO));
  const match = /^(-?)([\d,]+)(?:\.(\d*))?$/.exec(text);
  if (!match) return { ok: false, error: "Enter a valid amount" };

  const [, sign, whole = "", fraction = ""] = match;
  if (!PLAIN.test(whole) && !INTERNATIONAL.test(whole) && !SOUTH_ASIAN.test(whole)) {
    return { ok: false, error: "Check the comma placement" };
  }
  if (fraction.length > decimals) {
    return { ok: false, error: `${currency} allows ${decimals} decimal places` };
  }

  const minor = BigInt(whole.replaceAll(",", "") + fraction.padEnd(decimals, "0"));
  if (minor > MAX_MINOR) return { ok: false, error: "Amount is too large" };
  return { ok: true, minor: sign ? -minor : minor };
}
