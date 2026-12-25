import { isLoggedIn } from "@/lib/auth";
import { read, write } from "@/lib/db";
import { docSchema, syncSchema } from "@/lib/schema";
import type { Doc } from "@/lib/types";

const PAGE = 200;
const MAX_BYTES = 3_000_000; // Vercel caps a response at 4.5 MB

const guarded = (table: string) =>
  `on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at, rev = excluded.rev
   where ${table}.updated_at < excluded.updated_at`;

function upsert({ kind, data }: Doc) {
  const json = JSON.stringify(data);
  if (kind === "invoice") {
    return {
      text: `insert into invoices (id, data, created_at, updated_at, rev)
             values ($1, $2::jsonb, $3::timestamptz, $4::bigint, nextval('rev_seq')) ${guarded("invoices")}`,
      params: [data.id, json, data.createdAt, data.updatedAt],
    };
  }
  const table = kind === "template" ? "templates" : "settings";
  return {
    text: `insert into ${table} (id, data, updated_at, rev)
           values ($1, $2::jsonb, $3::bigint, nextval('rev_seq')) ${guarded(table)}`,
    params: [data.id, json, data.updatedAt],
  };
}

/** Pushes local changes, then returns everything changed since the client's cursor. */
export async function POST(req: Request) {
  if (!(await isLoggedIn())) return Response.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const body = syncSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });

  // Checked one by one so a single bad record cannot block the rest of the queue.
  const docs: Doc[] = [];
  const rejected: number[] = [];
  body.data.docs.forEach((raw, i) => {
    const r = docSchema.safeParse(raw);
    if (r.success) docs.push(r.data);
    else rejected.push(i);
  });
  if (docs.length) await write(docs.map(upsert));

  const rows = await read(
    `select * from (
       select 'invoice' as kind, data, rev from invoices where rev > $1 and created_at > now() - interval '36 days'
       union all select 'template', data, rev from templates where rev > $1
       union all select 'settings', data, rev from settings where rev > $1
     ) changed order by rev limit ${PAGE}`,
    [body.data.since],
  );
  const out: unknown[] = [];
  let cursor = body.data.since;
  let bytes = 0;
  let more = rows.length === PAGE;
  for (const r of rows) {
    bytes += JSON.stringify(r.data).length;
    if (out.length && bytes > MAX_BYTES) {
      more = true;
      break;
    }
    out.push({ kind: r.kind, data: r.data });
    cursor = Number(r.rev);
  }
  return Response.json({ cursor, more, rejected, docs: out });
}
