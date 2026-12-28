import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { products, sales, units } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { vnd } from "@/lib/utils";
export const dynamic = "force-dynamic";
export default async function ReportsPage() {
  const session = await requireSession(["owner", "sales"]);
  const db = getDb();
  const [machineAgg] = await db.select({
    count: sql<number>`count(*)::int`,
    cost: sql<number>`coalesce(sum(${units.cost}),0)::bigint`,
    sale: sql<number>`coalesce(sum(${products.salePrice}),0)::bigint`,
  }).from(units).innerJoin(products, eq(units.productId, products.id)).where(eq(units.status, "in_stock"));
  const parts = await db.select().from(products).where(eq(products.kind, "part")).orderBy(asc(products.name));
  const partCost = parts.reduce((s, p) => s + p.stockQty * p.avgCost, 0);
  const partSale = parts.reduce((s, p) => s + p.stockQty * p.salePrice, 0);
  const low = parts.filter((p) => p.stockQty <= p.minStock);
  const [rev] = await db.select({
    today: sql<number>`coalesce(sum(case when ${sales.createdAt}::date = current_date then ${sales.total} else 0 end),0)::bigint`,
    month: sql<number>`coalesce(sum(case when date_trunc('month', ${sales.createdAt}) = date_trunc('month', now()) then ${sales.total} else 0 end),0)::bigint`,
    debt: sql<number>`coalesce(sum(greatest(${sales.total} - ${sales.paid}, 0)),0)::bigint`,
  }).from(sales);
  return (
    <>
      <h1>Báo cáo tồn kho &amp; doanh thu</h1>
      <div className="grid">
        <div className="card"><div className="muted">Máy tồn ({machineAgg.count} chiếc)</div>
          {session.role === "owner" && <div className="stat">{vnd(Number(machineAgg.cost))}</div>}
          <div className="muted">Giá trị theo giá bán: {vnd(Number(machineAgg.sale))}</div></div>
        <div className="card"><div className="muted">Phụ tùng tồn</div>
          {session.role === "owner" && <div className="stat">{vnd(partCost)}</div>}
          <div className="muted">Giá trị theo giá bán: {vnd(partSale)}</div></div>
        {session.role === "owner" && <div className="card"><div className="muted">Tổng giá trị tồn (giá vốn)</div><div className="stat">{vnd(Number(machineAgg.cost) + partCost)}</div></div>}
        <div className="card"><div className="muted">Doanh thu hôm nay / tháng</div><div className="stat">{vnd(Number(rev.today))}</div>
          <div className="muted">Tháng: {vnd(Number(rev.month))} · Khách còn nợ: {vnd(Number(rev.debt))}</div></div>
      </div>
      <h2>Phụ tùng sắp hết — danh sách cần nhập</h2>
      {low.length === 0 ? <p className="muted">Không có phụ tùng dưới mức tối thiểu.</p> : (
        <div className="tablewrap"><table><thead><tr><th>SKU</th><th>Phụ tùng</th><th>Tồn</th><th>Tối thiểu</th><th>Cần nhập thêm ít nhất</th></tr></thead>
          <tbody>{low.map((p) => <tr key={p.id}><td>{p.sku}</td><td>{p.name}</td><td><span className="badge warn">{p.stockQty}</span></td><td>{p.minStock}</td><td>{Math.max(0, p.minStock - p.stockQty + 1)}</td></tr>)}</tbody></table></div>)}
      <h2>Chi tiết tồn phụ tùng</h2>
      <div className="tablewrap"><table><thead><tr><th>SKU</th><th>Phụ tùng</th><th>Tồn</th><th>Giá bán</th>{session.role === "owner" && <><th>Giá vốn BQ</th><th>Giá trị vốn</th></>}</tr></thead>
        <tbody>{parts.map((p) => <tr key={p.id}><td>{p.sku}</td><td>{p.name}</td><td>{p.stockQty}</td><td>{vnd(p.salePrice)}</td>
          {session.role === "owner" && <><td>{vnd(p.avgCost)}</td><td>{vnd(p.stockQty * p.avgCost)}</td></>}</tr>)}</tbody></table></div>
      <p className="noprint"><a className="btn secondary" href="/api/export/stock">Xuất CSV tồn kho</a>{" "}
        <a className="btn secondary" href="/api/export/products">Xuất CSV danh mục</a></p>
    </>
  );
}
