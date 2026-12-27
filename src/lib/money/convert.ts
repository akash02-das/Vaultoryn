import { CURRENCIES, type CurrencyCode } from "./currencies";

/** Rates are decimal strings with up to twelve places, handled as whole numbers. */
const PLACES = 12;

export function scaleRate(rate: string) {
  const [whole = "0", fraction = ""] = rate.split(".");
  return BigInt(whole + fraction.padEnd(PLACES, "0").slice(0, PLACES));
}

/**
 * A rate as an exact fraction: one unit of the source costs `num / den` of the target.
 * Two published rates against the dollar make one without any rounding.
 */
export type Ratio = { num: bigint; den: bigint };

/** Converts minor units, rounding halves away from zero. */
export function convert(
  minor: bigint,
  from: CurrencyCode,
  to: CurrencyCode,
  { num, den }: Ratio,
): bigint {
  const top = minor * num * 10n ** BigInt(CURRENCIES[to].decimals);
  const bottom = den * 10n ** BigInt(CURRENCIES[from].decimals);
  const half = bottom / 2n;
  return (top < 0n ? top - half : top + half) / bottom;
}

/** The ratio written out, to at most eight significant figures. */
export function rateText({ num, den }: Ratio): string {
  const scaled = (num * 10n ** BigInt(PLACES)) / den;
  const digits = scaled.toString().padStart(PLACES + 1, "0");
  const value = `${digits.slice(0, -PLACES)}.${digits.slice(-PLACES)}`;
  const significant = digits.replace(/^0+/, "").length;
  const drop = Math.min(Math.max(significant - 8, 0), PLACES - 2);
  const [whole, fraction] = value.slice(0, value.length - drop).split(".");
  const trimmed = fraction!.replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole!;
}
