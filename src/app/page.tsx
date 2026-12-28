import Link from "next/link";
import { and, asc, eq, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { products, repairs, sales, units, warranties } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate, vnd } from "@/lib/utils";
import { Flash } from "./ui";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const db = getDb();
  const [machineAgg] = await db.select({
    count: sql<number>`count(*)::int`,
    costValue: sql<number>`coalesce(sum(${units.cost}),0)::bigint`,
  }).from(units).where(eq(units.status, "in_stock"));
  const [partAgg] = await db.select({
    costValue: sql<number>`coalesce(sum(${products.stockQty} * ${products.avgCost}),0)::bigint`,
    saleValue: sql<number>`coalesce(sum(${products.stockQty} * ${products.salePrice}),0)::bigint`,
  }).from(products).where(eq(products.kind, "part"));
  const lowStock = await db.select().from(products)
    .where(and(eq(products.kind, "part"), eq(products.active, true), sql`${products.stockQty} <= ${products.minStock}`))
    .orderBy(asc(products.stockQty)).limit(10);
  const openRepairs = await db.select().from(repairs)
    .where(sql`${repairs.status} not in ('returned','cancelled')`).orderBy(asc(repairs.dueDate)).limit(10);
  const overdue = openRepairs.filter((r) => r.dueDate && r.dueDate < new Date().toISOString().slice(0, 10));
  const [rev] = await db.select({
    today: sql<number>`coalesce(sum(case when ${sales.createdAt}::date = current_date then ${sales.total} else 0 end),0)::bigint`,
    month: sql<number>`coalesce(sum(case when date_trunc('month', ${sales.createdAt}) = date_trunc('month', now()) then ${sales.total} else 0 end),0)::bigint`,
  }).from(sales);
  const expiring = await db.select().from(warranties)
    .where(and(sql`${warranties.endDate} >= current_date`, lt(warranties.endDate, sql`current_date + interval '30 days'`)))
    .orderBy(asc(warranties.endDate)).limit(10);
  const totalCost = Number(machineAgg.costValue) + Number(partAgg.costValue);

  return (
    <>
      <h1>Tổng quan</h1>
      <Flash searchParams={sp} />
      <div className="grid">
        {session.role === "owner" && <div className="card"><div className="muted">Tổng giá trị tồn kho (giá vốn)</div><div className="stat">{vnd(totalCost)}</div><div className="muted">Máy {vnd(Number(machineAgg.costValue))} · Phụ tùng {vnd(Number(partAgg.costValue))}</div></div>}
        <div className="card"><div className="muted">Máy đang tồn</div><div className="stat">{machineAgg.count}</div><Link href="/stock">Xem kho máy</Link></div>
        <div className="card"><div className="muted">Doanh thu hôm nay / tháng</div><div className="stat">{vnd(Number(rev.today))}</div><div className="muted">Tháng này: {vnd(Number(rev.month))}</div></div>
        <div className="card"><div className="muted">Phiếu sửa đang mở</div><div className="stat">{openRepairs.length}{overdue.length ? <span className="badge bad" style={{ marginLeft: 8 }}>{overdue.length} quá hẹn</span> : null}</div><Link href="/repairs">Xem phiếu sửa</Link></div>
      </div>

      <h2>Phụ tùng sắp hết</h2>
      {lowStock.length === 0 ? <p className="muted">Không có phụ tùng dưới mức tồn tối thiểu.</p> : (
        <div className="tablewrap"><table><thead><tr><th>SKU</th><th>Phụ tùng</th><th>Tồn</th><th>Tối thiểu</th></tr></thead>
          <tbody>{lowStock.map((p) => <tr key={p.id}><td>{p.sku}</td><td>{p.name}</td><td><span className="badge warn">{p.stockQty}</span></td><td>{p.minStock}</td></tr>)}</tbody></table></div>
      )}

      <h2>Phiếu sửa đang chờ</h2>
      {openRepairs.length === 0 ? <p className="muted">Không có phiếu sửa đang mở.</p> : (
        <div className="tablewrap"><table><thead><tr><th>Mã phiếu</th><th>Lỗi</th><th>Trạng thái</th><th>Hẹn trả</th></tr></thead>
          <tbody>{openRepairs.map((r) => <tr key={r.id}><td><Link href={`/repairs/${r.id}`}>{r.code}</Link></td><td>{r.issue}</td><td>{r.status}</td><td>{fmtDate(r.dueDate)}</td></tr>)}</tbody></table></div>
      )}

      <h2>Bảo hành sắp hết hạn (30 ngày)</h2>
      {expiring.length === 0 ? <p className="muted">Không có máy sắp hết bảo hành.</p> : (
        <div className="tablewrap"><table><thead><tr><th>Mã bảo hành</th><th>Ngày hết hạn</th></tr></thead>
          <tbody>{expiring.map((w) => <tr key={w.id}><td><Link href={`/warranty?q=${w.code}`}>{w.code}</Link></td><td>{fmtDate(w.endDate)}</td></tr>)}</tbody></table></div>
      )}
    </>
  );
}
