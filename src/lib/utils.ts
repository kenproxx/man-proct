import { sql } from "drizzle-orm";
import { auditLog, counters } from "@/db/schema";
import type { Db } from "@/db";

export const vnd = (n: number | null | undefined) => new Intl.NumberFormat("vi-VN").format(n ?? 0) + "đ";
export const num = (v: FormDataEntryValue | null, fallback = 0) => {
  const n = Number(String(v ?? "").replace(/[.,\s]/g, ""));
  return Number.isFinite(n) ? n : fallback;
};
export const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
export const optStr = (v: FormDataEntryValue | null) => str(v) || null;
export const fmtDate = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d + (d.length === 10 ? "T00:00:00" : "")) : d;
  return date.toLocaleDateString("vi-VN");
};
export function addMonths(dateStr: string, months: number): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}
export const today = () => new Date().toISOString().slice(0, 10);

/** Sinh mã tuần tự MAY-000001 / BH-000001 / HD-... / SC-... an toàn trong transaction. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function nextCode(tx: any, name: string, prefix: string): Promise<string> {
  const rows = await tx.insert(counters).values({ name, value: 1 })
    .onConflictDoUpdate({ target: counters.name, set: { value: sql`${counters.value} + 1` } })
    .returning({ value: counters.value });
  return `${prefix}-${String(rows[0].value).padStart(6, "0")}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function audit(tx: any, userId: number | null, action: string, entity: string, entityId: number | null, detail?: string) {
  await tx.insert(auditLog).values({ userId, action, entity, entityId, detail: detail ?? null });
}

export function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(headers: string[], rows: unknown[][]): string {
  return "﻿" + [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
}
export function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const split = (line: string) => {
    const out: string[] = []; let cur = ""; let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
      else if (c === '"') quoted = true;
      else if (c === ",") { out.push(cur.trim()); cur = ""; }
      else cur += c;
    }
    out.push(cur.trim()); return out;
  };
  const headers = split(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = split(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => (row[h] = cells[i] ?? ""));
    return row;
  });
}
export type { Db };
