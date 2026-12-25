"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { addLine, computeTotals, discountLabel, displayEntry, formatVnd, MAX_QTY, parseAmount, parseEntry } from "@/lib/money";
import { invoiceCode, put, useStore } from "@/lib/store";
import type { Discount, Invoice, Line } from "@/lib/types";
import { printInvoice } from "./PrintHost";
import { toast } from "./ui";

export type Draft = {
  lines: Line[];
  discount: Discount | null;
  cash: number | null;
  entry: string;
  category: number | null;
  gender: "" | "nữ" | "nam";
  isReturn: boolean;
};

const EMPTY: Draft = { lines: [], discount: null, cash: null, entry: "", category: null, gender: "", isReturn: false };
const DRAFT_KEY = "draft";

export function readDraft(): Draft {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}") as Partial<Draft>) };
  } catch {
    return EMPTY;
  }
}
export const writeDraft = (d: Draft) => localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
export const draftFrom = (inv: Invoice): Draft => ({
  ...EMPTY,
  lines: inv.lines,
  discount: inv.discount,
  cash: inv.cash,
});

const PAD: [label: string, key: string, cls?: string, aria?: string][] = [
  ["7", "7"], ["8", "8"], ["9", "9"], ["⌫", "back", "op", "Xóa một số"],
  ["4", "4"], ["5", "5"], ["6", "6"], ["×", "*", "op", "Nhân số lượng"],
  ["1", "1"], ["2", "2"], ["3", "3"], ["Thêm", "add", "add"],
  ["0", "0", "wide"], ["000", ".000"],
];
const GENDERS = ["", "nữ", "nam"] as const;

export function Sale() {
  const { settings, invoices } = useStore();
  const [draft, setDraft] = useState<Draft>(readDraft);
  // The ref is the source of truth: two fast key presses must not both see the old draft.
  const ref = useRef(draft);
  const change = useCallback((patch: Partial<Draft>) => {
    ref.current = { ...ref.current, ...patch };
    setDraft(ref.current);
    writeDraft(ref.current);
  }, []);

  const { categories, quickPrices, quickDiscounts } = settings;
  const waiting = invoices.filter((i) => i.printQueued && i.status === "active");
  const nextWaiting = waiting.at(-1);

  const nameFor = (d: Draft) => {
    const c = d.category === null ? undefined : categories[d.category];
    return ((c?.name ?? "Hàng") + (d.gender && (!c || c.gendered) ? ` ${d.gender}` : "")).trim() || "Hàng";
  };

  const add = (price: number, qty: number) => {
    const d = ref.current;
    change({
      lines: addLine(d.lines, { name: nameFor(d), price, qty: d.isReturn ? -qty : qty }),
      entry: "",
      isReturn: false,
    });
  };

  /** Adds what is typed. Returns false only when the typed text is not usable. */
  const commit = (): boolean => {
    const { entry } = ref.current;
    if (!entry) return true;
    const e = parseEntry(entry);
    if (!e) {
      toast({ text: "Số tiền chưa đúng", bad: true });
      return false;
    }
    add(e.price, e.qty);
    return true;
  };

  const type = (ch: string) => {
    const { entry } = ref.current;
    if (ch === "*" && (!entry || entry.includes("*"))) return;
    // Both the dot key and the 000 key start a new group of thousands.
    if (ch.startsWith(".") && !/^[\d.]*\d$/.test(entry)) return;
    if (entry.length + ch.length <= 14) change({ entry: entry + ch });
  };

  const backspace = () => change({ entry: ref.current.entry.slice(0, -1) });

  const typedAmount = () => {
    const { entry } = ref.current;
    const n = parseAmount(entry);
    if (n === null) toast({ text: "Nhập số trước rồi bấm nút này", bad: true });
    return n;
  };

  const isOn = (q: Discount, d: Discount | null) => d?.type === q.type && d.value === q.value;

  const amountOff = () => {
    const value = typedAmount();
    if (value !== null) change({ discount: { type: "amount", value }, entry: "" });
  };

  /** F8. With a number typed: that amount off. Otherwise steps through the quick discounts, then none. */
  const discountKey = () => {
    if (ref.current.entry) return amountOff();
    const now = ref.current.discount;
    const at = quickDiscounts.findIndex((q) => isOn(q, now));
    change({ discount: now && at < 0 ? null : (quickDiscounts[at + 1] ?? null) });
  };

  const percent = () => {
    const { entry } = ref.current;
    const n = /^\d+$/.test(entry) ? Number(entry) : 0;
    if (n < 1 || n > 100) return toast({ text: "Nhập số từ 1 đến 100 rồi bấm nút này", bad: true });
    change({ discount: { type: "percent", value: n }, entry: "" });
  };

  const cash = () => {
    if (!ref.current.entry) return change({ cash: null });
    const n = typedAmount();
    if (n !== null) change({ cash: n, entry: "" });
  };

  const removeLine = (i: number) => {
    const before = ref.current.lines;
    if (!before[i]) return;
    change({ lines: before.filter((_, j) => j !== i) });
    toast({
      text: `Đã xóa ${before[i].name}`,
      action: {
        label: "Hoàn tác",
        run: () => {
          const now = ref.current.lines;
          change({ lines: [...now.slice(0, i), before[i], ...now.slice(i)] });
        },
      },
    });
  };

  const step = (i: number, by: number) => {
    const line = ref.current.lines[i];
    const size = Math.abs(line.qty) + by;
    if (size < 1) return removeLine(i);
    if (size > MAX_QTY) return;
    change({ lines: ref.current.lines.map((l, j) => (j === i ? { ...l, qty: Math.sign(l.qty) * size } : l)) });
  };

  const save = async (mode: "save" | "print" | "queue") => {
    if (!commit()) return;
    const d = ref.current;
    if (!d.lines.length) {
      if (mode === "print" && nextWaiting) return printWaiting();
      return toast("Hóa đơn đang trống");
    }
    const now = new Date();
    const invoice: Invoice = {
      id: crypto.randomUUID(),
      code: invoiceCode(now),
      createdAt: now.toISOString(),
      updatedAt: 0,
      lines: d.lines,
      discount: d.discount,
      ...computeTotals(d.lines, d.discount),
      cash: d.cash,
      status: "active",
      printQueued: mode === "queue",
    };
    // Cleared at once so a double press cannot save twice; restored if saving fails.
    change({ ...EMPTY });
    try {
      await put({ kind: "invoice", data: invoice });
    } catch {
      change(d);
      return toast({ text: "Không lưu được vào máy này, hóa đơn vẫn còn đây", bad: true });
    }
    if (mode === "print") printInvoice(invoice);
    toast(`${mode === "queue" ? "Đã gửi PC in" : "Đã lưu"}: ${formatVnd(invoice.total)}đ`);
  };

  const printWaiting = async () => {
    if (!nextWaiting) return;
    await put({ kind: "invoice", data: { ...nextWaiting, printQueued: false } });
    printInvoice(nextWaiting);
  };

  const cycleGender = () => change({ gender: GENDERS[(GENDERS.indexOf(ref.current.gender) + 1) % 3] });

  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const el = e.target as HTMLElement;
    if (el.closest("input, textarea, select")) return;
    if (e.key === "Enter" && el.closest("button, a")) return; // reached with Tab
    const run = (f: () => unknown) => {
      e.preventDefault();
      if (!e.repeat) void f();
    };
    const fn = /^F([1-7])$/.exec(e.key);
    if (fn) {
      const i = Number(fn[1]) - 1;
      return run(() => i < categories.length && change({ category: i }));
    }
    if (/^\d$/.test(e.key)) return run(() => type(e.key));
    switch (e.key) {
      case "*":
      case "x":
        return run(() => type("*"));
      case ".":
      case ",":
        return run(() => type("."));
      case "/":
        return run(cycleGender);
      case "-":
        return run(() => change({ isReturn: !ref.current.isReturn }));
      case "+":
        return run(cash);
      case "%":
        return run(percent);
      case "Enter":
        return run(commit);
      case "Backspace":
        e.preventDefault();
        return backspace();
      case "Escape":
        return run(() => change({ entry: "", isReturn: false }));
      case "Delete":
        return run(() => removeLine(ref.current.lines.length - 1));
      case "F8":
        return run(discountKey);
      case "F9":
        return run(() => save("print"));
      case "F10":
        return run(() => save("save"));
    }
  };
  const keyRef = useRef(onKey);
  useEffect(() => {
    keyRef.current = onKey;
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const totals = computeTotals(draft.lines, draft.discount);
  const parsed = parseEntry(draft.entry);
  const shown = displayEntry(draft.entry);

  return (
    <div className="sale">
      {nextWaiting && (
        <button className="waiting" onClick={printWaiting}>
          {waiting.length} hóa đơn chờ in. In {formatVnd(nextWaiting.total)}đ
          {!draft.lines.length && !draft.entry && <kbd>F9</kbd>}
        </button>
      )}
      <section className="entry-pane">
        <div className="cats">
          {categories.map((c, i) => (
            <button
              key={i}
              className={draft.category === i ? "on" : ""}
              aria-pressed={draft.category === i}
              onClick={() => change({ category: draft.category === i ? null : i })}
            >
              {c.name} <kbd>F{i + 1}</kbd>
            </button>
          ))}
          {(["nữ", "nam"] as const).map((g) => (
            <button
              key={g}
              className={`gender ${draft.gender === g ? "on" : ""}`}
              aria-pressed={draft.gender === g}
              onClick={() => change({ gender: draft.gender === g ? "" : g })}
            >
              {g === "nữ" ? "Nữ" : "Nam"} <kbd>/</kbd>
            </button>
          ))}
        </div>

        <div className={`display ${draft.isReturn ? "ret" : ""}`} data-testid="display">
          <span className="what">
            {draft.isReturn && "TRẢ: "}
            {nameFor(draft)}
          </span>
          <span className="typed">
            {shown.main}
            <i>{shown.auto}</i>
            {shown.qty}
          </span>
          <span className="full">
            {parsed && parsed.qty > 1 ? `= ${formatVnd(parsed.price * parsed.qty)}đ` : "\u00a0"}
          </span>
        </div>

        <div className="quick">
          {quickPrices.map((p) => (
            <button key={p} onClick={() => add(p, 1)}>
              {p % 1000 ? formatVnd(p) : `${formatVnd(p / 1000)}K`}
            </button>
          ))}
        </div>

        <div className="pad">
          {PAD.map(([label, ch, cls, aria]) => (
            <button
              key={label}
              className={`key ${cls ?? ""}`}
              aria-label={aria}
              onClick={() => (ch === "back" ? backspace() : ch === "add" ? commit() : type(ch))}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="discounts" role="group" aria-label="Giảm giá">
          <span>
            Giảm giá <kbd>F8</kbd>
          </span>
          {quickDiscounts.map((q) => (
            <button
              key={q.type + q.value}
              className={isOn(q, draft.discount) ? "on" : ""}
              aria-pressed={isOn(q, draft.discount)}
              onClick={() => change({ discount: isOn(q, draft.discount) ? null : q })}
            >
              -{discountLabel(q)}
            </button>
          ))}
          <button onClick={amountOff} title="Gõ số tiền trước, rồi bấm">
            Số tiền
          </button>
          <button onClick={percent} title="Gõ số phần trăm trước, rồi bấm">
            Số %
          </button>
        </div>

        <div className="tools">
          <button className={draft.isReturn ? "on ret" : ""} onClick={() => change({ isReturn: !draft.isReturn })}>
            Trả hàng <kbd>-</kbd>
          </button>
          <button onClick={cash}>
            Khách đưa <kbd>+</kbd>
          </button>
        </div>
      </section>

      <section className="bill">
        <ul>
          {draft.lines.map((l, i) => (
            <li key={i} className={l.qty < 0 ? "ret" : ""}>
              <span className="n">
                {l.name}
                <small>
                  {l.qty < 0 && "Trả, "}
                  {formatVnd(l.price)}
                </small>
              </span>
              <span className="q">
                <button onClick={() => step(i, -1)} aria-label={`Bớt ${l.name}`}>
                  −
                </button>
                <b>{Math.abs(l.qty)}</b>
                <button onClick={() => step(i, 1)} aria-label={`Thêm ${l.name}`}>
                  +
                </button>
              </span>
              <span className="a">{formatVnd(l.price * l.qty)}</span>
              <button className="x" onClick={() => removeLine(i)} aria-label={`Xóa ${l.name}`}>
                ×
              </button>
            </li>
          ))}
          {!draft.lines.length && <li className="empty">Chọn loại, nhập giá, bấm Thêm</li>}
        </ul>
        <div className="sums">
          {draft.discount && (
            <button className="sum" onClick={() => change({ discount: null })} title="Bấm để bỏ giảm giá">
              <span>Giảm giá {draft.discount.type === "percent" && `${draft.discount.value}%`} (bấm để bỏ)</span>
              <span>-{formatVnd(totals.discountAmount)}</span>
            </button>
          )}
          <div className="sum total">
            <span>{totals.total < 0 ? "Hoàn lại" : "Tổng"}</span>
            <span data-testid="total">{formatVnd(Math.abs(totals.total))}đ</span>
          </div>
          {draft.cash !== null && (
            <button className="sum" onClick={() => change({ cash: null })} title="Bấm để bỏ">
              <span>Khách đưa {formatVnd(draft.cash)}</span>
              <span data-testid="change">
                {draft.cash >= totals.total
                  ? `Thối ${formatVnd(draft.cash - totals.total)}`
                  : `Thiếu ${formatVnd(totals.total - draft.cash)}`}
              </span>
            </button>
          )}
        </div>
        <div className="actions">
          <div className="mini">
            <span>{draft.lines.reduce((n, l) => n + Math.abs(l.qty), 0)} món</span>
            <span>{formatVnd(totals.total)}đ</span>
          </div>
          <button onClick={() => save("save")}>
            Lưu <kbd>F10</kbd>
          </button>
          <button className="queue" onClick={() => save("queue")}>
            Gửi PC in
          </button>
          <button className="primary" onClick={() => save("print")}>
            Lưu & In <kbd>F9</kbd>
          </button>
        </div>
      </section>
    </div>
  );
}
