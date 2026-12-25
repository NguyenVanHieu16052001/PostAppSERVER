"use client";

import { useEffect, useState } from "react";
import { formatVnd } from "@/lib/money";
import { activeTemplate, fetchDay, LOCAL_DAYS, put, useStore } from "@/lib/store";
import type { Invoice } from "@/lib/types";
import { printInvoice } from "./PrintHost";
import { Receipt } from "./Receipt";
import { draftFrom, readDraft, writeDraft } from "./Sale";
import { toast } from "./ui";

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function History({ onEdit }: { onEdit: () => void }) {
  const store = useStore();
  const [day, setDay] = useState(() => iso(new Date()));
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [old, setOld] = useState<{ day: string; list: Invoice[] | "error" } | null>(null);

  const from = new Date(`${day}T00:00:00`);
  const start = from.getTime();
  const [oldest] = useState(() => Date.now() - LOCAL_DAYS * 86_400_000);
  const isOld = start < oldest;

  useEffect(() => {
    if (!isOld || Number.isNaN(start)) return;
    let live = true;
    const a = new Date(start);
    const b = new Date(start);
    b.setDate(b.getDate() + 1);
    fetchDay(a, b)
      .then((list) => live && setOld({ day, list }))
      .catch(() => live && setOld({ day, list: "error" }));
    return () => void (live = false);
  }, [day, start, isOld]);

  const digits = query.replace(/\D/g, "");
  const q = query.trim().toLowerCase();
  const fetched = isOld && old?.day === day ? old.list : null;
  const byId = new Map(store.invoices.map((i) => [i.id, i]));
  let list: Invoice[];
  if (q) {
    list = store.invoices.filter(
      (i) => i.code.toLowerCase().includes(q) || (digits !== "" && String(Math.abs(i.total)).startsWith(digits)),
    );
  } else if (isOld) {
    list = Array.isArray(fetched) ? fetched.map((i) => byId.get(i.id) ?? i) : [];
  } else {
    list = store.invoices.filter((i) => iso(new Date(i.createdAt)) === day);
  }

  const active = list.filter((i) => i.status === "active");
  const revenue = active.reduce((s, i) => s + i.total, 0);
  const open = list.find((i) => i.id === openId);

  const save = (i: Invoice) =>
    put({ kind: "invoice", data: i }).catch(() => toast({ text: "Không lưu được", bad: true }));

  const copy = (i: Invoice) => {
    if (readDraft().lines.length && !confirm("Hóa đơn đang nhập sẽ bị thay thế. Tiếp tục?")) return;
    writeDraft(draftFrom(i));
    onEdit();
  };

  return (
    <div className="history">
      <section>
        <div className="filters">
          <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Ngày" />
          <input
            type="search"
            placeholder={`Tìm mã hoặc số tiền (${LOCAL_DAYS} ngày gần đây)`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="revenue">
          <span>
            {q ? "Kết quả" : "Doanh thu ngày"}: {active.length} hóa đơn
          </span>
          <b data-testid="revenue">{formatVnd(revenue)}đ</b>
        </div>
        <ul className="invoices">
          {list.map((i) => (
            <li key={i.id}>
              <button
                className={`${openId === i.id ? "on" : ""} ${i.status === "void" ? "void" : ""}`}
                onClick={() => setOpenId(openId === i.id ? null : i.id)}
              >
                <span>
                  {new Date(i.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                  <small>{i.code}</small>
                </span>
                <span className="names">{i.lines.map((l) => l.name).join(", ")}</span>
                <b>{formatVnd(i.total)}</b>
              </button>
            </li>
          ))}
          {!list.length && (
            <li className="empty">
              {!q && isOld && fetched === null
                ? "Đang tải..."
                : fetched === "error" && !q
                  ? "Không tải được. Kiểm tra mạng rồi chọn lại ngày."
                  : "Chưa có hóa đơn"}
            </li>
          )}
        </ul>
      </section>
      {open && (
        <section className="detail">
          <div className="detail-actions">
            <button className="primary" onClick={() => printInvoice(open)}>
              In lại
            </button>
            {open.status === "active" && (
              <button
                onClick={async () => {
                  await save({ ...open, printQueued: true });
                  toast("Đã gửi PC in");
                }}
              >
                Gửi PC in
              </button>
            )}
            <button onClick={() => copy(open)}>Nhân bản để sửa</button>
            {open.status === "active" ? (
              <button
                className="danger"
                onClick={() => {
                  if (confirm("Hủy hóa đơn này? Hóa đơn vẫn được giữ nhưng không tính doanh thu.")) {
                    void save({ ...open, status: "void", printQueued: false });
                  }
                }}
              >
                Hủy hóa đơn
              </button>
            ) : (
              <button onClick={() => save({ ...open, status: "active" })}>Bỏ hủy</button>
            )}
            <button onClick={() => setOpenId(null)}>Đóng</button>
          </div>
          <div className="paper">
            <Receipt invoice={open} template={activeTemplate(store)} settings={store.settings} />
          </div>
        </section>
      )}
    </div>
  );
}
