import { CURRENCIES, type CurrencyCode } from "./currencies";

export const NUMBER_FORMATS = ["south_asian", "international"] as const;
export type NumberFormat = (typeof NUMBER_FORMATS)[number];

// en-IN gives lakh/crore grouping; en-BD does not.
const LOCALES: Record<NumberFormat, string> = { south_asian: "en-IN", international: "en-US" };

/** Exact decimal string for a minor-unit integer, with no floating point involved. */
export function toDecimalString(minor: bigint, currency: CurrencyCode): string {
  const { decimals } = CURRENCIES[currency];
  const negative = minor < 0n;
  const digits = (negative ? -minor : minor).toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = decimals > 0 ? `.${digits.slice(-decimals)}` : "";
  return `${negative ? "-" : ""}${whole}${fraction}`;
}

export function formatMoney(
  minor: bigint,
  currency: CurrencyCode,
  options: { numberFormat?: NumberFormat; showCode?: boolean } = {},
): string {
  const { numberFormat = "south_asian", showCode = false } = options;
  const { decimals } = CURRENCIES[currency];
  const formatter = new Intl.NumberFormat(LOCALES[numberFormat], {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const parts = formatter.formatToParts(
    toDecimalString(minor, currency) as Intl.StringNumericLiteral,
  );
  const text = parts
    .map((part, index) => {
      // "৳ 1,25,000.00": keep a non-breaking space between the taka sign and the digits.
      const needsSpace =
        part.type === "currency" && currency === "BDT" && parts[index + 1]?.type === "integer";
      return needsSpace ? `${part.value}\u00a0` : part.value;
    })
    .join("");
  return showCode ? `${text} ${currency}` : text;
}

/** Reads a decimal string produced by `toDecimalString`, which always has every decimal place. */
export const fromDecimalString = (value: string) => BigInt(value.replace(".", ""));

/** Flips the sign of a typed amount. */
export function negateAmount(value: string) {
  const text = value.trim();
  return text.startsWith("-") ? text.slice(1) : `-${text}`;
}
