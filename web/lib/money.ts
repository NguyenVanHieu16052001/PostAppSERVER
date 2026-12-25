import type { Discount, Line } from "./types";

export const MAX_PRICE = 1_000_000_000;
export const MAX_QTY = 999;

/**
 * Amounts under 10,000 are typed in thousands ("150" is 150.000đ);
 * anything larger is taken as the full amount in đồng.
 */
export function parseAmount(text: string): number | null {
  if (!/^\d+(\.\d*)?$/.test(text)) return null;
  const n = Number(text);
  const vnd = Math.round(n < 10_000 ? n * 1000 : n);
  return vnd > 0 && vnd <= MAX_PRICE ? vnd : null;
}

/** Parses what the cashier typed: "150" or "150*2". */
export function parseEntry(text: string): { price: number; qty: number } | null {
  const [amount, qtyText, ...rest] = text.split("*");
  if (rest.length) return null;
  const price = parseAmount(amount);
  if (price === null) return null;
  if (!qtyText) return { price, qty: 1 };
  const qty = /^\d+$/.test(qtyText) ? Number(qtyText) : 0;
  return qty >= 1 && qty <= MAX_QTY ? { price, qty } : null;
}

export function computeTotals(lines: Line[], discount: Discount | null) {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  let discountAmount = 0;
  if (discount && subtotal > 0) {
    const raw = discount.type === "percent" ? Math.round((subtotal * discount.value) / 100) : discount.value;
    discountAmount = Math.min(raw, subtotal);
  }
  return { subtotal, discountAmount, total: subtotal - discountAmount };
}

/** Adds a line, merging it with an identical item so repeats raise the quantity. */
export function addLine(lines: Line[], line: Line): Line[] {
  const i = lines.findIndex(
    (l) =>
      l.name === line.name &&
      l.price === line.price &&
      l.qty > 0 === line.qty > 0 &&
      Math.abs(l.qty + line.qty) <= MAX_QTY,
  );
  if (i < 0) return [...lines, line];
  return lines.map((l, j) => (j === i ? { ...l, qty: l.qty + line.qty } : l));
}

export function formatVnd(n: number): string {
  return (n < 0 ? "-" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, ".");
}
