import { afterEach, describe, expect, it, vi } from "vitest";
import { download } from "@/modules/rates/providers";

const json = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }));

afterEach(() => vi.unstubAllGlobals());

describe("downloading rates", () => {
  it("reads the main source and ignores what it does not know or trust", async () => {
    const fetch = vi.fn((url: string) => {
      void url;
      return json([
        { date: "2026-12-24", base: "USD", quote: "BDT", rate: 122.5 },
        { date: "2026-12-24", base: "USD", quote: "XXX", rate: 2 },
        { date: "2026-12-24", base: "USD", quote: "INR", rate: -1 },
        { date: "yesterday", base: "USD", quote: "GBP", rate: 0.8 },
      ]);
    });
    vi.stubGlobal("fetch", fetch);

    expect(await download("2026-12-20", "2026-12-27")).toEqual([
      { currency: "BDT", date: "2026-12-24", perUsd: "122.500000000000", source: "frankfurter" },
    ]);
    const url = new URL(fetch.mock.calls[0]![0]);
    expect(url.host).toBe("api.frankfurter.dev");
    expect([...url.searchParams.keys()]).toEqual(["base", "quotes", "from", "to"]);
  });

  it("falls back to the second source, and to its second host", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", (url: string) => {
      if (url.includes("frankfurter")) return json({}, 503);
      if (url.includes("jsdelivr")) return Promise.reject(new Error("unreachable"));
      const date = url.includes("latest.") ? "2026-12-27" : "2026-12-20";
      return json({ date, usd: { bdt: 122.75, btc: 0.00001 } });
    });

    const rows = await download("2026-12-20", "2026-12-27");
    expect(rows.map((row) => [row.currency, row.date, row.source])).toEqual([
      ["BDT", "2026-12-20", "currency-api"],
      ["BDT", "2026-12-27", "currency-api"],
    ]);
  });

  it("returns nothing when every source is down", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    expect(await download("2026-12-20", "2026-12-27")).toEqual([]);
  });
});
