import Link from "next/link";
import { desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, products, repairs, units, warranties } from "@/db/schema";
import { requireSession } from "@/lib/auth";
export const dynamic = "force-dynamic";
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSession();
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const db = getDb();
  const like = `%${query}%`;
  const [productRows, customerRows, unitRows, repairRows] = query ? await Promise.all([
    db.select().from(products).where(or(ilike(products.name, like), ilike(products.sku, like), ilike(products.oemCode, like), ilike(products.substituteCode, like))).limit(30),
    db.select().from(customers).where(or(ilike(customers.name, like), ilike(customers.phone, like))).limit(30),
    db.select({ u: units, product: products.name }).from(units).innerJoin(products, eq(units.productId, products.id))
      .where(or(ilike(units.code, like), ilike(units.serialNo, like), ilike(units.barcode, like))).limit(30),
    db.select({ r: repairs, customer: customers.name }).from(repairs).innerJoin(customers, eq(repairs.customerId, customers.id))
      .where(or(ilike(repairs.code, like), ilike(repairs.issue, like), ilike(customers.phone, like))).orderBy(desc(repairs.id)).limit(30),
  ]) : [[], [], [], []];
  const warrantyRows = query ? await db.select().from(warranties).where(ilike(warranties.code, like)).limit(10) : [];
  return (
    <>
      <h1>Tìm kiếm</h1>
      <form method="get" className="card">
        <label>Tên/SKU/mã OEM, tên/SĐT khách, mã máy/seri/mã vạch, mã bảo hành, mã phiếu sửa (máy quét mã vạch gõ như bàn phím cũng dùng được)</label>
        <input name="q" defaultValue={query} autoFocus placeholder="Gõ hoặc quét mã rồi Enter" />
        <button>Tìm</button>
      </form>
      {query && <>
        <h2>Sản phẩm</h2>
        {productRows.length === 0 ? <p className="muted">Không có.</p> : <ul>{productRows.map((p) => <li key={p.id}>{p.sku} — {p.name} ({p.kind === "part" ? `tồn ${p.stockQty}` : p.kind})</li>)}</ul>}
        <h2>Khách hàng</h2>
        {customerRows.length === 0 ? <p className="muted">Không có.</p> : <ul>{customerRows.map((c) => <li key={c.id}><Link href={`/customers/${c.id}`}>{c.name}</Link> — {c.phone}</li>)}</ul>}
        <h2>Máy từng chiếc</h2>
        {unitRows.length === 0 ? <p className="muted">Không có.</p> : <ul>{unitRows.map((r) => <li key={r.u.id}>{r.u.code} — {r.product} ({r.u.status}){r.u.serialNo ? ` · seri ${r.u.serialNo}` : ""}</li>)}</ul>}
        <h2>Bảo hành</h2>
        {warrantyRows.length === 0 ? <p className="muted">Không có.</p> : <ul>{warrantyRows.map((w) => <li key={w.id}><Link href={`/warranty?q=${w.code}`}>{w.code}</Link> đến {w.endDate}</li>)}</ul>}
        <h2>Phiếu sửa</h2>
        {repairRows.length === 0 ? <p className="muted">Không có.</p> : <ul>{repairRows.map((r) => <li key={r.r.id}><Link href={`/repairs/${r.r.id}`}>{r.r.code}</Link> — {r.customer}: {r.r.issue} ({r.r.status})</li>)}</ul>}
      </>}
    </>
  );
}
