import { describe, expect, it } from "vitest";
import { convert, rateText, scaleRate } from "@/lib/money/convert";

const ratio = (rate: string) => ({ num: scaleRate(rate), den: scaleRate("1") });

describe("converting money", () => {
  it("is exact and rounds halves away from zero", () => {
    expect(convert(10_000n, "USD", "BDT", ratio("122.5"))).toBe(1_225_000n);
    expect(convert(1n, "USD", "BDT", ratio("0.5"))).toBe(1n);
    expect(convert(-1n, "USD", "BDT", ratio("0.5"))).toBe(-1n);
    expect(convert(1n, "USD", "BDT", ratio("0.4999"))).toBe(0n);
  });

  it("respects each currency's decimal places", () => {
    // ¥1,000 (no decimals) at 0.75 taka each is ৳750.00.
    expect(convert(1000n, "JPY", "BDT", ratio("0.75"))).toBe(75_000n);
    // 1.000 Kuwaiti dinar (three decimals) at $3.25 is $3.25.
    expect(convert(1000n, "KWD", "USD", ratio("3.25"))).toBe(325n);
  });

  it("keeps a cross rate as a fraction, so a third loses nothing", () => {
    const third = { num: scaleRate("1"), den: scaleRate("3") };
    expect(convert(300n, "GBP", "USD", third)).toBe(100n);
    expect(convert(9_000_000_000_000_000n, "GBP", "USD", third)).toBe(3_000_000_000_000_000n);
  });

  it("writes a rate to eight significant figures", () => {
    expect(rateText(ratio("122.5"))).toBe("122.5");
    expect(rateText(ratio("1"))).toBe("1");
    expect(rateText({ num: scaleRate("1"), den: scaleRate("3") })).toBe("0.33333333");
    expect(rateText({ num: scaleRate("1"), den: scaleRate("150") })).toBe("0.0066666666");
    expect(rateText(ratio("123456789.5"))).toBe("123456789.5");
  });
});
