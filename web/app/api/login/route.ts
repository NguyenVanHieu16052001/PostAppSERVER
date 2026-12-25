import { z } from "zod";
import { authConfig, loginMatches, startSession } from "@/lib/auth";
import { read, write } from "@/lib/db";

const PER_IP = 8;
const OVERALL = 60; // guesses spread over many addresses are capped too

export async function POST(req: Request) {
  const config = authConfig();
  if (!config) {
    return Response.json({ error: "Máy chủ chưa đặt APP_PASSWORD (từ 6 ký tự) hoặc AUTH_SECRET (từ 32 ký tự)." }, { status: 500 });
  }
  const body = z.object({ username: z.string().max(100), password: z.string().max(200) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });

  const ip = req.headers.get("x-real-ip") ?? "local";
  // Record first, then count, so parallel guesses cannot slip past the limit.
  await write([
    { text: "delete from login_attempts where at < now() - interval '15 minutes'" },
    { text: "insert into login_attempts (ip) values ($1)", params: [ip] },
  ]);
  const [n] = await read(
    "select count(*)::int as total, (count(*) filter (where ip = $1))::int as mine from login_attempts",
    [ip],
  );
  if (Number(n.mine) > PER_IP || Number(n.total) > OVERALL) {
    return Response.json({ error: "Nhập sai quá nhiều lần. Thử lại sau 15 phút." }, { status: 429 });
  }
  if (!loginMatches(body.data, config)) {
    return Response.json({ error: "Sai tên đăng nhập hoặc mật khẩu" }, { status: 401 });
  }
  await write([{ text: "delete from login_attempts where ip = $1", params: [ip] }]);
  await startSession(config);
  return Response.json({ ok: true });
}
