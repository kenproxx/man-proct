import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export type Role = "owner" | "sales" | "technician";
export interface Session { uid: number; name: string; role: Role; exp: number }
export const ROLE_LABEL: Record<Role, string> = { owner: "Chủ shop", sales: "Bán hàng", technician: "Kỹ thuật" };

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("Chưa cấu hình AUTH_SECRET.");
  return s;
}
function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
export async function createSession(user: { id: number; name: string; role: Role }) {
  const session: Session = { uid: user.id, name: user.name, role: user.role, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const jar = await cookies();
  jar.set("session", `${payload}.${sign(payload)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
}
export async function destroySession() {
  const jar = await cookies();
  jar.delete("session");
}
export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const raw = jar.get("session")?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  try {
    const expected = sign(payload);
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (session.exp < Date.now()) return null;
    return session;
  } catch { return null; }
}
export async function requireSession(roles?: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (roles && !roles.includes(session.role)) redirect("/?error=" + encodeURIComponent("Tài khoản không có quyền vào mục này."));
  return session;
}
