"use client";

import { useState } from "react";
import { SAMPLE_INVOICE } from "@/lib/defaults";
import { discountLabel, formatVnd, parseAmount } from "@/lib/money";
import { logout, put, useStore } from "@/lib/store";
import type { Discount, Settings } from "@/lib/types";
import { BANKS } from "@/lib/vietqr";
import { printInvoice } from "./PrintHost";
import { Check, NumberInput, toast } from "./ui";

export function SettingsPage() {
  const { settings: s, pending, rejected } = useStore();
  const [price, setPrice] = useState("");
  const [off, setOff] = useState("");
  const save = (patch: Partial<Settings>) =>
    void put({ kind: "settings", data: { ...s, ...patch } }).catch(() => toast({ text: "Không lưu được", bad: true }));
  const paper = (patch: Partial<Settings["paper"]>) => save({ paper: { ...s.paper, ...patch } });
  const cat = (i: number, patch: Partial<Settings["categories"][number]>) =>
    save({ categories: s.categories.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  const addPrice = () => {
    const n = parseAmount(price);
    if (n === null) return toast({ text: "Số tiền chưa đúng", bad: true });
    setPrice("");
    if (s.quickPrices.length < 12 && !s.quickPrices.includes(n)) {
      save({ quickPrices: [...s.quickPrices, n].sort((a, b) => a - b) });
    }
  };

  const addDiscount = (type: Discount["type"]) => {
    const text = off.trim();
    const n = type === "amount" ? parseAmount(text) : /^\d+$/.test(text) ? Number(text) : 0;
    if (!n || (type === "percent" && n > 100)) return toast({ text: "Số giảm giá chưa đúng", bad: true });
    if (s.quickDiscounts.length >= 6) return toast({ text: "Tối đa 6 nút, hãy xóa bớt", bad: true });
    setOff("");
    if (!s.quickDiscounts.some((d) => d.type === type && d.value === n)) {
      save({ quickDiscounts: [...s.quickDiscounts, { type, value: n }] });
    }
  };

  return (
    <div className="settings">
      <section className="card">
        <h2>Giấy in</h2>
        <div className="btns">
          {[58, 80].map((w) => (
            <button key={w} className={s.paper.width === w ? "on" : ""} onClick={() => paper({ width: w })}>
              {w}mm
            </button>
          ))}
          <button className="primary" onClick={() => printInvoice(SAMPLE_INVOICE)}>
            In test
          </button>
        </div>
        <NumberInput label="Khổ giấy (mm)" value={s.paper.width} min={30} max={210} onChange={(width) => paper({ width })} />
        <NumberInput label="Lề hai bên (mm)" value={s.paper.margin} min={0} max={20} step={0.5} onChange={(margin) => paper({ margin })} />
        <NumberInput label="Lệch ngang (mm, âm là sang trái)" value={s.paper.offsetX} min={-20} max={20} step={0.5} onChange={(offsetX) => paper({ offsetX })} />
        <NumberInput label="Tỷ lệ chữ (%)" value={s.paper.scale} min={50} max={150} step={5} onChange={(scale) => paper({ scale })} />
        <p className="hint">
          Trong hộp thoại in: chọn đúng máy in hóa đơn, Lề là Mặc định, Tỷ lệ là 100. Cắt giấy và mở két tiền chỉnh trong
          driver máy in của Windows.
        </p>
        <details>
          <summary>In ngay, không hiện hộp thoại</summary>
          <ol>
            <li>Trong Windows, đặt máy in hóa đơn làm máy in mặc định.</li>
            <li>
              Tạo shortcut mới, ô vị trí nhập:
              <code>
                {`"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --user-data-dir="%LOCALAPPDATA%\\POS-Chrome" --kiosk-printing --app=${
                  typeof location === "undefined" ? "" : location.origin
                }`}
              </code>
            </li>
            <li>Mở app bằng shortcut đó. Bấm In là ra giấy.</li>
          </ol>
        </details>
      </section>

      <section className="card">
        <h2>Loại hàng</h2>
        {s.categories.map((c, i) => (
          <div className="cat-row" key={i}>
            <kbd>F{i + 1}</kbd>
            <input value={c.name} maxLength={40} onChange={(e) => cat(i, { name: e.target.value })} aria-label={`Loại F${i + 1}`} />
            <Check label="Nam/Nữ" checked={c.gendered} onChange={(v) => cat(i, { gendered: v })} />
            <button onClick={() => save({ categories: s.categories.filter((_, j) => j !== i) })} aria-label={`Xóa loại ${c.name}`}>
              ×
            </button>
          </div>
        ))}
        {s.categories.length < 7 && (
          <button onClick={() => save({ categories: [...s.categories, { name: "Loại mới", gendered: false }] })}>+ Thêm loại</button>
        )}
        <h2>Giá bấm nhanh</h2>
        <div className="btns">
          {s.quickPrices.map((p) => (
            <button key={p} title="Bấm để xóa" onClick={() => save({ quickPrices: s.quickPrices.filter((x) => x !== p) })}>
              {formatVnd(p)} ×
            </button>
          ))}
        </div>
        <form
          className="inline"
          onSubmit={(e) => {
            e.preventDefault();
            addPrice();
          }}
        >
          <input value={price} inputMode="decimal" placeholder="150 = 150.000đ" onChange={(e) => setPrice(e.target.value)} aria-label="Giá mới" />
          <button>Thêm</button>
        </form>
        <h2>Giảm giá bấm nhanh</h2>
        <div className="btns">
          {s.quickDiscounts.map((d) => (
            <button
              key={d.type + d.value}
              title="Bấm để xóa"
              onClick={() => save({ quickDiscounts: s.quickDiscounts.filter((x) => x !== d) })}
            >
              -{discountLabel(d)} ×
            </button>
          ))}
        </div>
        <div className="inline">
          <input value={off} inputMode="decimal" placeholder="15 hoặc 20.000" onChange={(e) => setOff(e.target.value)} aria-label="Mức giảm mới" />
          <button onClick={() => addDiscount("percent")}>Thêm %</button>
          <button onClick={() => addDiscount("amount")}>Thêm tiền</button>
        </div>
        <p className="hint">Phím F8 lần lượt chọn các mức này, mức đầu tiên là mặc định.</p>
      </section>

      <section className="card">
        <h2>QR chuyển khoản</h2>
        <label className="field">
          <span>Ngân hàng</span>
          <select
            value={s.bank.bin}
            onChange={(e) =>
              save({ bank: { ...s.bank, bin: e.target.value, name: BANKS.find(([b]) => b === e.target.value)?.[1] ?? "" } })
            }
          >
            <option value="">Không in QR</option>
            {BANKS.map(([bin, name]) => (
              <option key={bin} value={bin}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Số tài khoản</span>
          <input
            value={s.bank.account}
            maxLength={19}
            onChange={(e) => save({ bank: { ...s.bank, account: e.target.value.replace(/[^A-Za-z0-9]/g, "") } })}
          />
        </label>
        <p className="hint">Quét thử bằng app ngân hàng và kiểm tra đúng tên chủ tài khoản trước khi dùng cho khách.</p>
        <h2>Thiết bị này</h2>
        <p className="hint">
          {pending ? `${pending} mục chưa gửi lên cloud.` : "Mọi thứ đã đồng bộ."}
          {rejected > 0 && ` ${rejected} mục bị máy chủ từ chối, chỉ còn trên máy này.`}
        </p>
        <button
          onClick={async () => {
            if (!(await logout())) toast({ text: "Còn dữ liệu chưa gửi lên cloud, chưa thể đăng xuất", bad: true });
          }}
        >
          Đăng xuất
        </button>
      </section>
    </div>
  );
}
