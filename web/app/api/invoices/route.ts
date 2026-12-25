import { z } from "zod";
import { isLoggedIn } from "@/lib/auth";
import { read } from "@/lib/db";

const query = z.object({ from: z.iso.datetime(), to: z.iso.datetime() });

/** Invoices for one day, for dates older than what devices keep locally. */
export async function GET(req: Request) {
  if (!(await isLoggedIn())) return Response.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const q = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return Response.json({ error: "Ngày không hợp lệ" }, { status: 400 });
  const rows = await read(
    `select data from invoices where created_at >= $1::timestamptz and created_at < $2::timestamptz
     order by created_at desc limit 2000`,
    [q.data.from, q.data.to],
  );
  return Response.json({ invoices: rows.map((r) => r.data) });
}
