/**
 * Where published rates come from. A request carries only currency codes and dates, never
 * anything about a person or their money.
 */
import { CURRENCY_CODES, isCurrencyCode, type CurrencyCode } from "@/lib/money/currencies";

export type RateRow = { currency: CurrencyCode; date: string; perUsd: string; source: string };

const wanted = CURRENCY_CODES.filter((code) => code !== "USD");

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

/** Keeps only currencies we know, with a sensible rate. */
function row(currency: string, date: unknown, rate: unknown, source: string): RateRow[] {
  const valid =
    isCurrencyCode(currency) &&
    currency !== "USD" &&
    typeof rate === "number" &&
    rate > 1e-6 &&
    rate < 1e9 &&
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date);
  return valid ? [{ currency, date, perUsd: rate.toFixed(12), source }] : [];
}

/** Central-bank rates, with history: https://frankfurter.dev */
export async function fromFrankfurter(from: string, to: string): Promise<RateRow[]> {
  const data = await getJson(
    `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${wanted.join(",")}&from=${from}&to=${to}`,
  );
  if (!Array.isArray(data)) throw new Error("Unexpected reply from frankfurter");
  return data.flatMap((item: { quote?: string; date?: unknown; rate?: unknown }) =>
    row(item.quote ?? "", item.date, item.rate, "frankfurter"),
  );
}

/** The fallback: one day per request, from either of two hosts. */
export async function fromCurrencyApi(date: string | "latest"): Promise<RateRow[]> {
  const hosts = [
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/usd.json`,
    `https://${date}.currency-api.pages.dev/v1/currencies/usd.json`,
  ];
  let failure: unknown;
  for (const url of hosts) {
    try {
      const data = (await getJson(url)) as { date?: unknown; usd?: Record<string, unknown> };
      return Object.entries(data.usd ?? {}).flatMap(([code, rate]) =>
        row(code.toUpperCase(), data.date, rate, "currency-api"),
      );
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

/** Rates covering a range of dates, as completely as the sources that answer can manage. */
export async function download(from: string, to: string): Promise<RateRow[]> {
  try {
    const rows = await fromFrankfurter(from, to);
    if (rows.length) return rows;
  } catch (error) {
    console.warn("Exchange rates: the main source failed.", (error as Error).message);
  }
  // Only the two ends of the range: the fallback has no range query.
  const days = await Promise.allSettled([fromCurrencyApi(from), fromCurrencyApi("latest")]);
  return days.flatMap((day) => (day.status === "fulfilled" ? day.value : []));
}
