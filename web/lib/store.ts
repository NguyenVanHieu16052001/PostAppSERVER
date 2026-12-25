"use client";

import { createStore, del, entries, get, set, setMany, update } from "idb-keyval";
import { useSyncExternalStore } from "react";
import { DEFAULT_SETTINGS, DEFAULT_TEMPLATE } from "./defaults";
import type { Doc, Invoice, Settings, Template } from "./types";

// Everything is written to IndexedDB first and pushed to the cloud afterwards.
// The newest `updatedAt` wins when two devices change the same record.

type Rec = Doc & { dirty: boolean; rejected?: boolean };

type State = {
  ready: boolean;
  auth: "checking" | "in" | "out";
  online: boolean;
  invoices: Invoice[]; // newest first
  templates: Template[];
  settings: Settings;
  pending: number;
  rejected: number;
};

const INITIAL: State = {
  ready: false,
  auth: "checking",
  online: true,
  invoices: [],
  templates: [DEFAULT_TEMPLATE],
  settings: DEFAULT_SETTINGS,
  pending: 0,
  rejected: 0,
};

const KEEP_MS = 36 * 86_400_000;
const POLL_MS = 10_000;
// Neon's free plan has a monthly compute allowance and only sleeps when nobody
// asks. An untouched screen therefore stops polling; the next touch syncs at once.
const IDLE_MS = 10 * 60_000;
const BATCH_BYTES = 2_000_000;

let state = INITIAL;
const listeners = new Set<() => void>();
const records = new Map<string, Rec>();
const idb = typeof indexedDB === "undefined" ? undefined : createStore("web-pos", "kv");
let channel: BroadcastChannel | undefined;

const keyOf = (d: Doc) => `doc:${d.kind}:${d.data.id}`;

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function publish() {
  const invoices: Invoice[] = [];
  const templates: Template[] = [];
  let settings = DEFAULT_SETTINGS;
  let pending = 0;
  let rejected = 0;
  for (const r of records.values()) {
    if (r.kind === "invoice") invoices.push(r.data);
    else if (r.kind === "template") {
      if (!r.data.deleted) templates.push(r.data);
    } else settings = { ...DEFAULT_SETTINGS, ...r.data }; // fills fields added after it was saved
    if (r.rejected) rejected++;
    else if (r.dirty) pending++;
  }
  invoices.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  templates.sort((a, b) => a.name.localeCompare(b.name, "vi"));
  if (!templates.some((t) => t.id === DEFAULT_TEMPLATE.id)) templates.unshift(DEFAULT_TEMPLATE);
  setState({ invoices, templates, settings, pending, rejected });
}

async function load() {
  const cutoff = new Date(Date.now() - KEEP_MS).toISOString();
  const fresh = new Map<string, Rec>();
  for (const [k, v] of await entries<string, Rec>(idb)) {
    if (!k.startsWith("doc:")) continue;
    if (v.kind === "invoice" && !v.dirty && v.data.createdAt < cutoff) await del(k, idb);
    else fresh.set(k, v);
  }
  // A save still on its way to disk is newer than what was just read.
  for (const [k, r] of records) {
    if (r.data.updatedAt > (fresh.get(k)?.data.updatedAt ?? -1) && r.dirty) fresh.set(k, r);
  }
  records.clear();
  fresh.forEach((v, k) => records.set(k, v));
  publish();
}

/** Saves locally and resolves once it is safely on disk. The cloud copy follows. */
export async function put(doc: Doc): Promise<void> {
  const key = keyOf(doc);
  const updatedAt = Math.max(Date.now(), (records.get(key)?.data.updatedAt ?? 0) + 1, doc.data.updatedAt + 1);
  const rec = { ...doc, data: { ...doc.data, updatedAt }, dirty: true } as Rec;
  records.set(key, rec);
  publish();
  await set(key, rec, idb);
  channel?.postMessage("changed");
  scheduleSync(800);
}

async function merge(docs: Doc[]) {
  for (const doc of docs) {
    const key = keyOf(doc);
    const mine = records.get(key);
    if (mine && mine.data.updatedAt > doc.data.updatedAt) continue;
    const rec = { ...doc, dirty: false } as Rec;
    records.set(key, rec);
    await set(key, rec, idb);
  }
}

/** Clears the dirty flag unless the record changed again while it was being sent. */
async function settle(sent: Rec, rejected: boolean) {
  const key = keyOf(sent);
  const done = (r: Rec | undefined): Rec | undefined =>
    r && r.data.updatedAt === sent.data.updatedAt ? { ...r, dirty: rejected, rejected } : r;
  const next = done(records.get(key));
  if (next) records.set(key, next);
  await update<Rec>(key, (r) => done(r) ?? next ?? sent, idb);
}

function nextBatch(): Rec[] {
  const batch: Rec[] = [];
  let bytes = 0;
  for (const r of records.values()) {
    if (!r.dirty || r.rejected) continue;
    bytes += JSON.stringify(r.data).length;
    if (batch.length && (bytes > BATCH_BYTES || batch.length >= 50)) break;
    batch.push(r);
  }
  return batch;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | undefined;
let again = false;
let lastActive = 0;
let asleep = false;

function scheduleSync(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), ms);
}

export function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = runSync().finally(() => {
    running = undefined;
    if (again) {
      again = false;
      scheduleSync(0);
    } else if (document.visibilityState === "visible" && state.auth !== "out") {
      if (Date.now() - lastActive < IDLE_MS || nextBatch().length) scheduleSync(POLL_MS);
      else asleep = true;
    }
  });
  return running;
}

async function runSync() {
  try {
    for (;;) {
      const since = (await get<number>("cursor", idb)) ?? 0;
      const batch = nextBatch();
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ since, docs: batch.map(({ kind, data }) => ({ kind, data })) }),
      });
      if (res.status === 401) return setState({ auth: "out", online: true });
      if (!res.ok) throw new Error(`sync ${res.status}`);
      const body = (await res.json()) as { cursor: number; more: boolean; rejected: number[]; docs: Doc[] };
      for (const [i, rec] of batch.entries()) await settle(rec, body.rejected.includes(i));
      await merge(body.docs);
      await set("cursor", body.cursor, idb);
      if (batch.length || body.docs.length) {
        publish();
        channel?.postMessage("changed");
      }
      setState({ auth: "in", online: true });
      if (!body.more && !nextBatch().length) return;
    }
  } catch {
    // Offline or server trouble: keep selling, the queue is retried on the next poll.
    setState({ online: false, auth: state.auth === "checking" ? "in" : state.auth });
  }
}

let started = false;
export function start() {
  if (started) return;
  started = true;
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel("web-pos");
    channel.onmessage = () => void load();
  }
  lastActive = Date.now();
  const wake = () => {
    if (document.visibilityState !== "visible") return;
    lastActive = Date.now();
    asleep = false;
    void sync();
  };
  const touched = () => {
    lastActive = Date.now();
    if (asleep) wake();
  };
  for (const type of ["pointerdown", "pointermove", "keydown"]) window.addEventListener(type, touched, { passive: true });
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);
  void load()
    .catch(() => undefined)
    .then(() => {
      setState({ ready: true });
      return sync();
    });
}

export async function login(username: string, password: string): Promise<string | null> {
  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) return ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Lỗi máy chủ";
    setState({ auth: "in" });
    void sync();
    return null;
  } catch {
    return "Không có mạng";
  }
}

/** Signs out and removes saved data from this device. Refuses while anything is unsent. */
export async function logout(): Promise<boolean> {
  await sync();
  if (state.pending || state.rejected || !state.online) return false;
  await fetch("/api/logout", { method: "POST" });
  const keys = [...records.keys()];
  records.clear();
  await setMany([["cursor", 0]], idb);
  for (const k of keys) await del(k, idb);
  publish();
  setState({ auth: "out" });
  return true;
}

export async function fetchDay(from: Date, to: Date): Promise<Invoice[]> {
  const q = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  const res = await fetch(`/api/invoices?${q}`);
  if (!res.ok) throw new Error(`invoices ${res.status}`);
  return ((await res.json()) as { invoices: Invoice[] }).invoices;
}

/** How far back invoices are kept on this device. */
export const LOCAL_DAYS = 35;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useStore = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );

export function activeTemplate(s: Pick<State, "templates" | "settings">): Template {
  return s.templates.find((t) => t.id === s.settings.activeTemplateId) ?? s.templates[0];
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Readable number that needs no server: date-time plus a two-character device tag. */
export function invoiceCode(d: Date): string {
  let tag = localStorage.getItem("device");
  if (!tag) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    tag = [...crypto.getRandomValues(new Uint8Array(2))].map((b) => chars[b % chars.length]).join("");
    localStorage.setItem("device", tag);
  }
  return (
    pad(d.getDate()) + pad(d.getMonth() + 1) + pad(d.getFullYear() % 100) +
    `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${tag}`
  );
}
