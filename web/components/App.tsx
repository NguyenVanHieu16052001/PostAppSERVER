"use client";

import { useEffect, useState } from "react";
import { login, start, useStore } from "@/lib/store";
import { History } from "./History";
import { PrintHost } from "./PrintHost";
import { Sale } from "./Sale";
import { SettingsPage } from "./SettingsPage";
import { TemplateEditor } from "./TemplateEditor";
import { Toaster } from "./ui";

const TABS = { sale: "Bán hàng", history: "Hóa đơn", design: "Mẫu in", settings: "Cài đặt" };
type Tab = keyof typeof TABS;

export function App() {
  const { ready, auth, online, pending, rejected } = useStore();
  const [tab, setTab] = useState<Tab>("sale");
  useEffect(start, []);

  if (!ready || auth === "checking") return <p className="loading">Đang mở...</p>;
  if (auth === "out") return <Login />;

  const status = !online
    ? `Mất kết nối${pending ? `, ${pending} chờ gửi` : ""}`
    : rejected
      ? `${rejected} mục lỗi`
      : pending
        ? "Đang gửi..."
        : "Đã đồng bộ";
  return (
    <div
      className="app"
      // Clicking a button must not take keyboard focus, or the next Enter would press it again.
      onMouseDown={(e) => (e.target as HTMLElement).closest("button") && e.preventDefault()}
    >
      <nav>
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>
            {TABS[t]}
          </button>
        ))}
        <span className={`status ${!online || rejected ? "bad" : ""}`} data-testid="status">
          {status}
        </span>
      </nav>
      <main>
        {tab === "sale" && <Sale />}
        {tab === "history" && <History onEdit={() => setTab("sale")} />}
        {tab === "design" && <TemplateEditor />}
        {tab === "settings" && <SettingsPage />}
      </main>
      <PrintHost />
      <Toaster />
    </div>
  );
}

function Login() {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="login card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError((await login(pin)) ?? "");
        setBusy(false);
        setPin("");
      }}
    >
      <h1>Tính tiền</h1>
      <label className="field">
        <span>Mã PIN</span>
        <input type="password" autoComplete="current-password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || !pin}>
        Vào
      </button>
    </form>
  );
}
