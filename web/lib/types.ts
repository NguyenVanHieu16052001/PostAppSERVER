export type Line = { name: string; price: number; qty: number }; // qty < 0 is a return
export type Discount = { type: "percent" | "amount"; value: number };

export type Invoice = {
  id: string;
  code: string;
  createdAt: string;
  updatedAt: number;
  lines: Line[];
  discount: Discount | null;
  subtotal: number;
  discountAmount: number;
  total: number;
  cash: number | null;
  status: "active" | "void";
  printQueued: boolean;
};

export type Align = "left" | "center" | "right";
type TextStyle = { size: number; bold: boolean; italic: boolean; align: Align };

export type Block = { id: string } & (
  | ({ type: "text"; text: string } & TextStyle)
  | ({ type: "meta"; showCode: boolean } & TextStyle)
  | { type: "items"; size: number; header: boolean; showQty: boolean; showPrice: boolean }
  | { type: "totals"; size: number; totalSize: number; showCash: boolean }
  // `original` is the shrunken greyscale picture, kept so darkness can be changed later
  | { type: "image"; src: string; original: string; width: number; align: Align; mode: "logo" | "photo"; threshold: number }
  | { type: "line"; dashed: boolean }
  | { type: "space"; height: number }
  | { type: "qr"; width: number; caption: string }
);
export type BlockType = Block["type"];

export type Template = { id: string; name: string; blocks: Block[]; updatedAt: number; deleted: boolean };

export type Settings = {
  id: "main";
  updatedAt: number;
  activeTemplateId: string;
  paper: { width: number; margin: number; offsetX: number; scale: number };
  categories: { name: string; gendered: boolean }[];
  quickPrices: number[];
  quickDiscounts: Discount[];
  bank: { bin: string; account: string; name: string };
};

export type Doc =
  | { kind: "invoice"; data: Invoice }
  | { kind: "template"; data: Template }
  | { kind: "settings"; data: Settings };
