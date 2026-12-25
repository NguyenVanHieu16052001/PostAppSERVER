import "server-only";

type Stmt = { text: string; params?: unknown[] };
type Row = Record<string, unknown>;
type Tx = (stmts: Stmt[]) => Promise<Row[][]>;

// Every write takes this lock first, so `rev` values become visible in order
// and a client polling "rev > last seen" can never skip a row.
const LOCK: Stmt = { text: "select pg_advisory_xact_lock(724001)" };

const SCHEMA: Stmt[] = [
  LOCK,
  { text: "create sequence if not exists rev_seq" },
  {
    text: `create table if not exists invoices (
      id text primary key, data jsonb not null, created_at timestamptz not null,
      updated_at bigint not null, rev bigint not null)`,
  },
  { text: "create index if not exists invoices_rev on invoices (rev)" },
  { text: "create index if not exists invoices_created on invoices (created_at)" },
  {
    text: `create table if not exists templates (
      id text primary key, data jsonb not null, updated_at bigint not null, rev bigint not null)`,
  },
  {
    text: `create table if not exists settings (
      id text primary key, data jsonb not null, updated_at bigint not null, rev bigint not null)`,
  },
  { text: "create table if not exists login_attempts (ip text not null, at timestamptz not null default now())" },
];

async function connect(): Promise<Tx> {
  const url = process.env.DATABASE_URL;
  let tx: Tx;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    tx = async (stmts) => (await sql.transaction(stmts.map((s) => sql.query(s.text, s.params ?? [])))) as Row[][];
  } else if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set");
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("node:fs");
    const dir = process.env.PGLITE_DIR ?? ".data/pg";
    if (!dir.startsWith("memory:")) mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir);
    tx = (stmts) =>
      db.transaction(async (t) => {
        const out: Row[][] = [];
        for (const s of stmts) out.push((await t.query<Row>(s.text, s.params ?? [])).rows);
        return out;
      });
  }
  await tx(SCHEMA);
  return tx;
}

// Kept on globalThis because route bundles do not share module state.
const store = globalThis as unknown as { __posDb?: Promise<Tx> };
function db(): Promise<Tx> {
  store.__posDb ??= connect().catch((e) => {
    store.__posDb = undefined;
    throw e;
  });
  return store.__posDb;
}

export async function read(text: string, params: unknown[] = []): Promise<Row[]> {
  return (await (await db())([{ text, params }]))[0];
}

export async function write(stmts: Stmt[]): Promise<Row[][]> {
  return (await (await db())([LOCK, ...stmts])).slice(1);
}
