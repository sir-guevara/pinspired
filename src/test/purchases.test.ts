import { describe, expect, it } from "vitest";
import { canArchive, priceToCents, purchaseSchema } from "@/lib/purchases";

describe("purchase prices in USD", () => {
  it("stores dollars and cents without rounding errors", () => {
    expect(priceToCents("19.99")).toBe(1999);
    expect(priceToCents("0.29")).toBe(29);
    expect(priceToCents("12.5")).toBe(1250);
  });
  it("keeps a missing price distinct from a free item", () => {
    expect(priceToCents("")).toBeNull();
    expect(priceToCents("0")).toBe(0);
  });
  it.each(["-1", "1.999", "NaN", "1e2", "10000000"])("refuses invalid price %s", (price) => {
    expect(
      purchaseSchema.safeParse({ itemId: "00000000-0000-4000-8000-000000000001", price, shop: "" })
        .success,
    ).toBe(false);
  });
});

describe("finished board archive", () => {
  it("allows a finished nonempty board", () => expect(canArchive(3, 3)).toBe(true));
  it("does not offer archive on an unfinished or empty board", () => {
    expect(canArchive(3, 2)).toBe(false);
    expect(canArchive(0, 0)).toBe(false);
  });
});
