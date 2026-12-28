import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { getSession } from "@/lib/auth";
import { toCsv } from "@/lib/utils";

export const dynamic = "force-dynamic";

function download(body: string, filename: string, type = "text/csv; charset=utf-8") {
  return new Response(body, { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${filename}"` } });
}

export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const session = await getSession();
  if (!session || session.role === "technician") return new Response("Không có quyền", { status: 403 });
  const { kind } = await params;
  const db = getDb();
  const stamp = new Date().toISOString().slice(0, 10);

  if (kind === "products") {
    const rows = await db.select().from(s.products).orderBy(asc(s.products.sku));
    return download(toCsv(
      ["kind", "sku", "name", "oem_code", "substitute_code", "sale_price", "min_stock", "stock_qty", "avg_cost"],
      rows.map((p) => [p.kind, p.sku, p.name, p.oemCode, p.substituteCode, p.salePrice, p.minStock, p.stockQty, session.role === "owner" ? p.avgCost : ""]),
    ), `danh-muc-${stamp}.csv`);
  }
  if (kind === "customers") {
    const rows = await db.select().from(s.customers).orderBy(asc(s.customers.name));
    return download(toCsv(["name", "phone", "address", "zalo", "notes"],
      rows.map((c) => [c.name, c.phone, c.address, c.zalo, c.notes])), `khach-hang-${stamp}.csv`);
  }
  if (kind === "stock") {
    const unitRows = await db.select({ u: s.units, product: s.products.name, sku: s.products.sku })
      .from(s.units).innerJoin(s.products, eq(s.units.productId, s.products.id)).orderBy(asc(s.units.code));
    const partRows = await db.select().from(s.products).where(eq(s.products.kind, "part")).orderBy(asc(s.products.sku));
    const lines: unknown[][] = [
      ...unitRows.map((r) => ["machine_unit", r.sku, r.product, r.u.code, r.u.serialNo ?? "", r.u.status, 1, session.role === "owner" ? r.u.cost : ""]),
      ...partRows.map((p) => ["part", p.sku, p.name, "", "", "", p.stockQty, session.role === "owner" ? p.avgCost : ""]),
    ];
    return download(toCsv(["type", "sku", "name", "unit_code", "serial_no", "status", "qty", "unit_cost"], lines), `ton-kho-${stamp}.csv`);
  }
  if (kind === "backup") {
    if (session.role !== "owner") return new Response("Chỉ chủ shop mới sao lưu toàn bộ", { status: 403 });
    const tables = {
      users: await db.select({ id: s.users.id, name: s.users.name, email: s.users.email, role: s.users.role, active: s.users.active }).from(s.users),
      brands: await db.select().from(s.brands),
      models: await db.select().from(s.models),
      suppliers: await db.select().from(s.suppliers),
      customers: await db.select().from(s.customers),
      products: await db.select().from(s.products),
      compatibility: await db.select().from(s.compatibility),
      units: await db.select().from(s.units),
      stockMoves: await db.select().from(s.stockMoves),
      sales: await db.select().from(s.sales),
      saleItems: await db.select().from(s.saleItems),
      warranties: await db.select().from(s.warranties),
      repairs: await db.select().from(s.repairs),
      repairItems: await db.select().from(s.repairItems),
      auditLog: await db.select().from(s.auditLog),
      counters: await db.select().from(s.counters),
    };
    return download(JSON.stringify({ exportedAt: new Date().toISOString(), tables }, null, 2),
      `sao-luu-toan-bo-${stamp}.json`, "application/json; charset=utf-8");
  }
  return new Response("Không rõ loại xuất dữ liệu", { status: 404 });
}
