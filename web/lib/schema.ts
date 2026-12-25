import { z } from "zod";
import { DEFAULT_SETTINGS } from "./defaults";
import { computeTotals, MAX_PRICE, MAX_QTY } from "./money";

const discount = z.discriminatedUnion("type", [
  z.object({ type: z.literal("percent"), value: z.number().positive().max(100) }),
  z.object({ type: z.literal("amount"), value: z.number().int().positive().max(MAX_PRICE) }),
]);
const id = z.string().min(1).max(64);
const stamp = z.number().int().nonnegative();
const money = z.number().int().min(-1e12).max(1e12);
const size = z.number().min(5).max(60);
const align = z.enum(["left", "center", "right"]);
// Inline pictures only: a remote URL would leak every print to another server.
const picture = z.string().max(700_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/);

export const invoiceSchema = z
  .object({
    id,
    code: z.string().min(1).max(40),
    createdAt: z.iso.datetime(),
    updatedAt: stamp,
    lines: z
      .array(
        z.object({
          name: z.string().max(80),
          price: z.number().int().positive().max(MAX_PRICE),
          qty: z.number().int().min(-MAX_QTY).max(MAX_QTY).refine((q) => q !== 0),
        }),
      )
      .min(1)
      .max(300),
    discount: discount.nullable(),
    subtotal: money,
    discountAmount: money,
    total: money,
    cash: money.nonnegative().nullable(),
    status: z.enum(["active", "void"]),
    printQueued: z.boolean(),
  })
  .refine((i) => {
    const t = computeTotals(i.lines, i.discount);
    return t.subtotal === i.subtotal && t.discountAmount === i.discountAmount && t.total === i.total;
  }, "totals do not match lines");

const textStyle = { size, bold: z.boolean(), italic: z.boolean(), align };

const block = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("text"), text: z.string().max(2000), ...textStyle }),
  z.object({ id, type: z.literal("meta"), showCode: z.boolean(), ...textStyle }),
  z.object({
    id,
    type: z.literal("items"),
    size,
    header: z.boolean(),
    showQty: z.boolean(),
    showPrice: z.boolean(),
  }),
  z.object({ id, type: z.literal("totals"), size, totalSize: size, showCash: z.boolean() }),
  z.object({
    id,
    type: z.literal("image"),
    src: picture,
    original: picture,
    width: z.number().min(5).max(100),
    align,
    mode: z.enum(["logo", "photo"]),
    threshold: z.number().min(1).max(254),
  }),
  z.object({ id, type: z.literal("line"), dashed: z.boolean() }),
  z.object({ id, type: z.literal("space"), height: z.number().min(0).max(60) }),
  z.object({ id, type: z.literal("qr"), width: z.number().min(15).max(80), caption: z.string().max(200) }),
]);

export const templateSchema = z.object({
  id,
  name: z.string().max(80),
  blocks: z.array(block).max(60),
  updatedAt: stamp,
  deleted: z.boolean(),
});

export const settingsSchema = z.object({
  id: z.literal("main"),
  updatedAt: stamp,
  activeTemplateId: id,
  paper: z.object({
    width: z.number().min(30).max(210),
    margin: z.number().min(0).max(20),
    offsetX: z.number().min(-20).max(20),
    scale: z.number().min(50).max(150),
  }),
  categories: z.array(z.object({ name: z.string().max(40), gendered: z.boolean() })).max(7),
  quickPrices: z.array(z.number().int().positive().max(MAX_PRICE)).max(12),
  // Settings saved before this field existed do not have it.
  quickDiscounts: z.array(discount).max(6).default(DEFAULT_SETTINGS.quickDiscounts),
  bank: z.object({
    bin: z.string().regex(/^(\d{6})?$/),
    account: z.string().regex(/^[A-Za-z0-9]{0,19}$/),
    name: z.string().max(80),
  }),
});

export const docSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("invoice"), data: invoiceSchema }),
  z.object({ kind: z.literal("template"), data: templateSchema }),
  z.object({ kind: z.literal("settings"), data: settingsSchema }),
]);

export const syncSchema = z.object({
  since: z.number().int().nonnegative(),
  docs: z.array(z.unknown()).max(50),
});
