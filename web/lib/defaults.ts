import type { Block, BlockType, Invoice, Settings, Template } from "./types";

const text = { size: 10, bold: false, italic: false, align: "center" as const };

export const DEFAULT_BLOCKS: Block[] = [
  { id: "shop", type: "text", text: "SHOP NGUYEN TRUNG", ...text, size: 15, bold: true },
  { id: "meta", type: "meta", showCode: true, ...text },
  { id: "line1", type: "line", dashed: true },
  { id: "items", type: "items", size: 10, header: true, showQty: true, showPrice: true },
  { id: "line2", type: "line", dashed: true },
  { id: "totals", type: "totals", size: 10, totalSize: 14, showCash: true },
  { id: "qr", type: "qr", width: 32, caption: "Quét mã để chuyển khoản" },
  { id: "space1", type: "space", height: 2 },
  { id: "note", type: "text", text: "Cảm ơn quý khách!\nHàng mới được đổi trả trong vòng 7 ngày", ...text },
];

export const DEFAULT_TEMPLATE: Template = {
  id: "default",
  name: "Mẫu gốc",
  blocks: DEFAULT_BLOCKS,
  updatedAt: 0,
  deleted: false,
};

export const DEFAULT_SETTINGS: Settings = {
  id: "main",
  updatedAt: 0,
  activeTemplateId: "default",
  paper: { width: 80, margin: 4, offsetX: 0, scale: 100 },
  categories: [
    { name: "Áo", gendered: true },
    { name: "Quần", gendered: true },
    { name: "Váy", gendered: false },
    { name: "Đầm", gendered: false },
    { name: "Đồ bộ", gendered: true },
    { name: "Phụ kiện", gendered: true },
    { name: "Khác", gendered: false },
  ],
  quickPrices: [50_000, 100_000, 150_000, 200_000, 250_000, 300_000],
  quickDiscounts: [
    { type: "percent", value: 5 },
    { type: "percent", value: 10 },
  ],
  bank: { bin: "", account: "", name: "" },
};

export const BLOCK_LABELS: Record<BlockType, string> = {
  text: "Chữ",
  image: "Hình ảnh",
  meta: "Ngày giờ, mã",
  items: "Bảng hàng",
  totals: "Tổng tiền",
  line: "Đường kẻ",
  space: "Khoảng trống",
  qr: "QR chuyển khoản",
};

export function newBlock(type: Exclude<BlockType, "image">): Block {
  const id = crypto.randomUUID();
  switch (type) {
    case "text":
      return { id, type, text: "Nội dung mới", ...text };
    case "meta":
      return { id, type, showCode: true, ...text };
    case "items":
      return { id, type, size: 10, header: true, showQty: true, showPrice: true };
    case "totals":
      return { id, type, size: 10, totalSize: 14, showCash: true };
    case "line":
      return { id, type, dashed: true };
    case "space":
      return { id, type, height: 3 };
    case "qr":
      return { id, type, width: 32, caption: "Quét mã để chuyển khoản" };
  }
}

/** Shown in the designer and used for test prints. Never saved. */
export const SAMPLE_INVOICE: Invoice = {
  id: "sample",
  code: "IN-TEST",
  createdAt: "2026-01-01T03:00:00.000Z",
  updatedAt: 0,
  lines: [
    { name: "Áo nữ", price: 150_000, qty: 2 },
    { name: "Quần nam", price: 200_000, qty: 1 },
    { name: "Váy (trả)", price: 100_000, qty: -1 },
  ],
  discount: { type: "percent", value: 10 },
  subtotal: 400_000,
  discountAmount: 40_000,
  total: 360_000,
  cash: 500_000,
  status: "active",
  printQueued: false,
};
