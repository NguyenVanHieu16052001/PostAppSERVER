import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "pos_session";
const DAYS = 90;

/** Null when the server is not configured, in which case nobody can log in. */
export function authConfig() {
  const pin = process.env.APP_PIN ?? "";
  const secret = process.env.AUTH_SECRET ?? "";
  return pin.length >= 6 && secret.length >= 32 ? { pin, secret } : null;
}

const sha = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

// The PIN is part of the signed text, so changing it signs every device out.
const sign = (exp: string, c: { pin: string; secret: string }) =>
  createHmac("sha256", c.secret).update(`${exp}|${c.pin}`).digest("hex");

export const pinMatches = (input: string, pin: string) => same(input, pin);

export async function startSession(c: { pin: string; secret: string }) {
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
