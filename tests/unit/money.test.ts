import { describe, expect, it } from "vitest";
import { formatMoney, fromDecimalString, negateAmount, toDecimalString } from "@/lib/money/format";
import { parseAmount } from "@/lib/money/parse";

const nbsp = "\u00a0";

describe("formatMoney", () => {
  it("formats BDT with lakh grouping and a space after the taka sign", () => {
    expect(formatMoney(12_500_000n, "BDT")).toBe(`৳${nbsp}1,25,000.00`);
    expect(formatMoney(1_234_567_890n, "BDT")).toBe(`৳${nbsp}1,23,45,678.90`);
  });

  it("supports international grouping", () => {
    expect(formatMoney(12_500_000n, "BDT", { numberFormat: "international" })).toBe(
      `৳${nbsp}125,000.00`,
    );
    expect(formatMoney(12_500_000n, "USD", { numberFormat: "international" })).toBe("$125,000.00");
  });

  it("respects each currency's decimal places", () => {
    expect(formatMoney(1500n, "JPY", { numberFormat: "international" })).toBe("¥1,500");
    expect(toDecimalString(1500n, "KWD")).toBe("1.500");
  });

  it("handles negatives and small values", () => {
    expect(formatMoney(-5n, "BDT")).toBe(`-৳${nbsp}0.05`);
  });

  it("keeps precision beyond floating point range", () => {
    expect(formatMoney(900_719_925_474_099_312n, "USD", { numberFormat: "international" })).toBe(
      "$9,007,199,254,740,993.12",
    );
  });

  it("can show the code where symbols are ambiguous", () => {
    expect(formatMoney(100n, "NPR", { showCode: true })).toMatch(/ NPR$/);
  });
});

describe("parseAmount", () => {
  it.each([
    ["125000", 12_500_000n],
    ["1,25,000.00", 12_500_000n],
    ["125,000", 12_500_000n],
    ["১,২৫,০০০.৫", 12_500_050n],
    ["-0.05", -5n],
    [" 10. ", 1000n],
  ])("reads %s", (input, minor) => {
    expect(parseAmount(input, "BDT")).toEqual({ ok: true, minor });
  });

  it.each(["", "abc", "1,5", "12,34", "1.234", "1e5", ".5", "--1"])("rejects %j", (input) => {
    expect(parseAmount(input, "BDT").ok).toBe(false);
  });

  it("rejects decimals for a currency without minor units", () => {
    expect(parseAmount("10.5", "JPY").ok).toBe(false);
  });

  it("rejects values too large for the database", () => {
    expect(parseAmount("999999999999999999", "BDT").ok).toBe(false);
  });
});

describe("decimal string helpers", () => {
  it("round-trips without floating point", () => {
    expect(fromDecimalString("-90000000000000000.01")).toBe(-9_000_000_000_000_000_001n);
    expect(fromDecimalString("1500")).toBe(1500n);
  });

  it("flips a typed sign", () => {
    expect(negateAmount(" 5,000 ")).toBe("-5,000");
    expect(negateAmount("-100")).toBe("100");
  });
});
