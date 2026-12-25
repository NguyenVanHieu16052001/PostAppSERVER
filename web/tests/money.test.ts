import { describe, expect, it } from "vitest";
import { addLine, computeTotals, formatVnd, parseEntry } from "@/lib/money";

describe("parseEntry", () => {
  it.each([
    ["150", 150_000, 1],
    ["150*2", 150_000, 2],
    ["12.5", 12_500, 1],
    ["1500", 1_500_000, 1],
    ["150000", 150_000, 1], // full amount typed with the 000 key
    ["150*", 150_000, 1],
  ])("%s", (text, price, qty) => expect(parseEntry(text)).toEqual({ price, qty }));

  it.each(["", "0", "*2", "150*0", "abc", "1*2*3", "999999999999"])("rejects %j", (t) =>
    expect(parseEntry(t)).toBeNull(),
  );
});

describe("computeTotals", () => {
  const lines = [
    { name: "Áo", price: 150_000, qty: 2 },
    { name: "Quần", price: 200_000, qty: 1 },
  ];
  it("no discount", () =>
    expect(computeTotals(lines, null)).toEqual({ subtotal: 500_000, discountAmount: 0, total: 500_000 }));
  it("percent", () => expect(computeTotals(lines, { type: "percent", value: 10 }).total).toBe(450_000));
  it("amount", () => expect(computeTotals(lines, { type: "amount", value: 20_000 }).total).toBe(480_000));
  it("never discounts below zero", () =>
    expect(computeTotals(lines, { type: "amount", value: 9_000_000 }).total).toBe(0));
  it("subtracts returns", () =>
    expect(computeTotals([...lines, { name: "Váy", price: 100_000, qty: -1 }], null).total).toBe(400_000));
  it("gives no discount on a net refund", () =>
    expect(computeTotals([{ name: "Váy", price: 100_000, qty: -1 }], { type: "percent", value: 10 })).toEqual({
      subtotal: -100_000,
      discountAmount: 0,
      total: -100_000,
    }));
  it("keeps whole dong", () =>
    expect(computeTotals([{ name: "A", price: 12_345, qty: 1 }], { type: "percent", value: 5 }).discountAmount).toBe(617));
  it("empty", () => expect(computeTotals([], null).total).toBe(0));
});

describe("addLine", () => {
  const a = { name: "Áo", price: 1000, qty: 1 };
  it("merges the same item and price", () => expect(addLine([a], { ...a, qty: 2 })).toEqual([{ ...a, qty: 3 }]));
  it("keeps returns apart from sales", () => expect(addLine([a], { ...a, qty: -1 })).toHaveLength(2));
  it("keeps different prices apart", () => expect(addLine([a], { ...a, price: 2000 })).toHaveLength(2));
});

it("formats", () => expect(formatVnd(-1_250_000)).toBe("-1.250.000"));
