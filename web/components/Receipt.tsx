import QRCode from "qrcode";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { formatVnd } from "@/lib/money";
import type { Align, Block, Invoice, Settings, Template } from "@/lib/types";
import { vietQrPayload } from "@/lib/vietqr";

const pad = (n: number) => String(n).padStart(2, "0");
const day = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const time = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

type TextStyle = { size: number; bold: boolean; italic: boolean; align: Align };
const textCss = (s: TextStyle): CSSProperties => ({
  fontSize: `${s.size}pt`,
  fontWeight: s.bold ? 700 : 400,
  fontStyle: s.italic ? "italic" : "normal",
  textAlign: s.align,
});

function QrImage({ text, width }: { text: string; width: number }) {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  let path = "";
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y * size + x]) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg
      className="r-qr"
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      style={{ width: `${width}mm`, height: `${width}mm` }}
      shapeRendering="crispEdges"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}

function BlockView({ block: b, invoice, bank, editing }: BlockProps) {
  const at = new Date(invoice.createdAt);
  switch (b.type) {
    case "text":
      return (
        <div className="r-text" style={textCss(b)}>
          {b.text
            .replaceAll("{ma}", invoice.code)
            .replaceAll("{ngay}", day(at))
            .replaceAll("{gio}", time(at))
            .replaceAll("{tong}", formatVnd(invoice.total)) || "\u00a0"}
        </div>
      );
    case "meta":
      return (
        <div className="r-text" style={textCss(b)}>
          {day(at)} {time(at)}
          {b.showCode && `\nSố: ${invoice.code}`}
        </div>
      );
    case "items":
      return (
        <table className="r-items" style={{ fontSize: `${b.size}pt` }}>
          {b.header && (
            <thead>
              <tr>
                <th>Tên hàng</th>
                {b.showQty && <th>SL</th>}
                {b.showPrice && <th>Đơn giá</th>}
                <th>T.Tiền</th>
              </tr>
            </thead>
          )}
          <tbody>
            {invoice.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.name}</td>
                {b.showQty && <td>{l.qty}</td>}
                {b.showPrice && <td>{formatVnd(l.price)}</td>}
                <td>{formatVnd(l.price * l.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "totals": {
      const { discount, cash } = invoice;
      return (
        <div className="r-totals" style={{ fontSize: `${b.size}pt` }}>
          {invoice.discountAmount > 0 && (
            <>
              <Row label="Tổng" value={invoice.subtotal} />
              <Row
                label={discount?.type === "percent" ? `Giảm giá ${discount.value}%` : "Giảm giá"}
                value={-invoice.discountAmount}
              />
            </>
          )}
          <Row
            label={invoice.total < 0 ? "Hoàn lại" : "Thành tiền"}
            value={Math.abs(invoice.total)}
            style={{ fontSize: `${b.totalSize}pt`, fontWeight: 700 }}
          />
          {b.showCash && cash !== null && cash >= invoice.total && (
            <>
              <Row label="Khách đưa" value={cash} />
              <Row label="Tiền thối" value={cash - invoice.total} />
            </>
          )}
        </div>
      );
    }
    case "image":
      return (
        <div style={{ textAlign: b.align }}>
          <img className="r-img" src={b.src} alt="" style={{ width: `${b.width}%` }} />
        </div>
      );
    case "line":
      return <div className="r-line" style={{ borderTopStyle: b.dashed ? "dashed" : "solid" }} />;
    case "space":
      return <div style={{ height: `${b.height}mm` }} />;
    case "qr": {
      if (!bank.bin || !bank.account) {
        return editing ? <div className="r-hint">QR: nhập tài khoản ngân hàng trong Cài đặt để hiện</div> : null;
      }
      if (invoice.total <= 0) return null;
      const text = vietQrPayload({ ...bank, amount: invoice.total, note: `HD ${invoice.code}` });
      return (
        <div style={{ textAlign: "center", fontSize: "9pt" }}>
          <QrImage text={text} width={b.width} />
          {b.caption && <div>{b.caption}</div>}
          <div>
            {bank.name} {bank.account}
          </div>
        </div>
      );
    }
  }
}

function Row({ label, value, style }: { label: string; value: number; style?: CSSProperties }) {
  return (
    <div className="r-row" style={style}>
      <span>{label}</span>
      <span>{formatVnd(value)}</span>
    </div>
  );
}

type BlockProps = { block: Block; invoice: Invoice; bank: Settings["bank"]; editing?: boolean };

/** The one receipt renderer: used for previews, the designer and real prints. */
export function Receipt(props: {
  invoice: Invoice;
  template: Template;
  settings: Settings;
  /** The designer uses this to make each block draggable. */
  wrap?: (block: Block, node: ReactNode) => ReactNode;
}) {
  const { invoice, template, settings, wrap } = props;
  const { width, margin, offsetX, scale } = settings.paper;
  const zoom = scale / 100;
  return (
    <div className="receipt" style={{ width: `${width}mm`, padding: `2mm ${margin}mm` }}>
      <div style={{ position: "relative", left: `${offsetX}mm` }}>
        <div style={{ zoom }}>
          {invoice.status === "void" && <div className="r-void">ĐÃ HỦY</div>}
          {template.blocks.map((b) => {
            const node = <BlockView block={b} invoice={invoice} bank={settings.bank} editing={Boolean(wrap)} />;
            return <Fragment key={b.id}>{wrap ? wrap(b, node) : node}</Fragment>;
          })}
        </div>
      </div>
    </div>
  );
}
