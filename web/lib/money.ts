import type { Discount, Line } from "./types";

export const MAX_PRICE = 1_000_000_000;
export const MAX_QTY = 999;

/**
 * A dot separates thousands, as Vietnamese prices are written, so "5.000" is
 * exactly 5.000đ. Without a dot, amounts under 10,000 are in thousands ("150"
 * is 150.000đ) and anything larger is the full amount in đồng.
 */
export function parseAmount(text: string): number | null {
  if (!/^\d+(\.\d{3})*$/.test(text)) return null;
  const n = Number(text.replaceAll(".", ""));
  const vnd = text.includes(".") || n >= 10_000 ? n : n * 1000;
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

/** What the calculator shows while typing. `auto` is the ".000" added for the cashier. */
export function displayEntry(text: string): { main: string; auto: string; qty: string } {
  const [amount, qty] = text.split("*");
  const qtyText = qty === undefined ? "" : ` × ${qty}`;
  const vnd = parseAmount(amount);
  if (vnd === null) return { main: amount || "0", auto: "", qty: qtyText };
  const full = formatVnd(vnd);
  const added = !amount.includes(".") && Number(amount) < 10_000;
  return added ? { main: full.slice(0, -4), auto: ".000", qty: qtyText } : { main: full, auto: "", qty: qtyText };
}

export const discountLabel = (d: Discount) =>
  d.type === "percent" ? `${d.value}%` : d.value % 1000 ? `${formatVnd(d.value)}đ` : `${formatVnd(d.value / 1000)}K`;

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
