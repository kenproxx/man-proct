import Link from "next/link";
import { asc, desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, products, sales, units } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate, vnd } from "@/lib/utils";
import { Flash } from "../ui";
import Pos from "./pos";

export const dynamic = "force-dynamic";

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  await requireSession(["owner", "sales"]);
  const sp = await searchParams;
  const db = getDb();
  const [unitRows, partRows, saleRows] = await Promise.all([
    db.select({ id: units.id, code: units.code, serialNo: units.serialNo, product: products.name, salePrice: products.salePrice })
      .from(units).innerJoin(products, eq(units.productId, products.id)).where(eq(units.status, "in_stock")).orderBy(asc(units.code)),
    db.select().from(products).where(ne(products.kind, "machine")).orderBy(asc(products.name)),
    db.select({ s: sales, customer: customers.name, phone: customers.phone }).from(sales)
      .leftJoin(customers, eq(sales.customerId, customers.id)).orderBy(desc(sales.id)).limit(50),
  ]);
  return (
    <>
      <h1>Bán hàng</h1><Flash searchParams={sp} />
      <div className="card"><Pos units={unitRows} parts={partRows.map((p) => ({ id: p.id, sku: p.sku, name: p.name, stockQty: p.stockQty, salePrice: p.salePrice, kind: p.kind }))} /></div>
      <h2>Đơn bán gần đây</h2>
      <div className="tablewrap"><table><thead><tr><th>Mã đơn</th><th>Ngày</th><th>Khách</th><th>Tổng</th><th>Đã trả</th><th>Còn nợ</th></tr></thead>
        <tbody>{saleRows.map((r) => <tr key={r.s.id}><td><Link href={`/sales/${r.s.id}`}>{r.s.code}</Link></td><td>{fmtDate(r.s.deliveryDate)}</td>
          <td>{r.customer ? `${r.customer} (${r.phone})` : "Khách lẻ"}</td><td>{vnd(r.s.total)}</td><td>{vnd(r.s.paid)}</td>
          <td>{r.s.total - r.s.paid > 0 ? <span className="badge warn">{vnd(r.s.total - r.s.paid)}</span> : "—"}</td></tr>)}</tbody></table></div>
    </>
  );
}
