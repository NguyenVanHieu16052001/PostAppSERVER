import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "pos_session";
const DAYS = 90;

type Config = { username: string; password: string; secret: string };

/** Null when the server is not configured, in which case nobody can log in. */
export function authConfig(): Config | null {
  const username = (process.env.APP_USERNAME || "admin").toLowerCase();
  const password = process.env.APP_PASSWORD ?? "";
  const secret = process.env.AUTH_SECRET ?? "";
  return password.length >= 6 && secret.length >= 32 ? { username, password, secret } : null;
}

const sha = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

// The login is part of the signed text, so changing it signs every device out.
const sign = (exp: string, c: Config) =>
  createHmac("sha256", c.secret).update(`${exp}|${c.username}|${c.password}`).digest("hex");

/** The username ignores case and stray spaces; the password must match exactly. */
export function loginMatches(input: { username: string; password: string }, c: Config): boolean {
  const user = same(input.username.trim().toLowerCase(), c.username);
  const pass = same(input.password, c.password);
  return user && pass;
}

export async function startSession(c: Config) {
  const exp = String(Date.now() + DAYS * 86_400_000);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp, c)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: Boolean(process.env.VERCEL),
    path: "/",
    maxAge: DAYS * 86_400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function isLoggedIn(): Promise<boolean> {
  const c = authConfig();
  const [exp, sig] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  return Boolean(c && exp && sig && same(sig, sign(exp, c)) && Number(exp) > Date.now());
}
