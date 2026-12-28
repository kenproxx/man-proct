import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { customers, products, repairs, sales, units, warranties } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate, vnd } from "@/lib/utils";
export const dynamic = "force-dynamic";
export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireSession(["owner", "sales"]);
  const { id } = await params;
  const db = getDb();
  const [customer] = await db.select().from(customers).where(eq(customers.id, Number(id)));
  if (!customer) notFound();
  const [saleRows, warrantyRows, repairRows] = await Promise.all([
    db.select().from(sales).where(eq(sales.customerId, customer.id)).orderBy(desc(sales.id)),
    db.select({ w: warranties, unitCode: units.code, serialNo: units.serialNo, product: products.name })
      .from(warranties).innerJoin(units, eq(warranties.unitId, units.id))
      .innerJoin(products, eq(units.productId, products.id)).where(eq(warranties.customerId, customer.id)),
    db.select().from(repairs).where(eq(repairs.customerId, customer.id)).orderBy(desc(repairs.id)),
  ]);
  const todayStr = new Date().toISOString().slice(0, 10);
  return (
    <>
      <h1>{customer.name}</h1>
      <p>SĐT: <strong>{customer.phone}</strong>{customer.address && <> · {customer.address}</>}{customer.zalo && <> · Zalo: {customer.zalo}</>}</p>
      <h2>Máy đã mua &amp; bảo hành</h2>
      <div className="tablewrap"><table><thead><tr><th>Mã bảo hành</th><th>Máy</th><th>Mã máy/seri</th><th>Mua ngày</th><th>Hết bảo hành</th><th>Trạng thái</th></tr></thead>
        <tbody>{warrantyRows.map((r) => <tr key={r.w.id}><td>{r.w.code}</td><td>{r.product}</td><td>{r.unitCode}{r.serialNo ? ` / ${r.serialNo}` : ""}</td>
          <td>{fmtDate(r.w.startDate)}</td><td>{fmtDate(r.w.endDate)}</td>
          <td>{r.w.endDate >= todayStr ? <span className="badge ok">Còn bảo hành</span> : <span className="badge bad">Hết bảo hành</span>}</td></tr>)}</tbody></table></div>
      <h2>Đơn mua</h2>
      <div className="tablewrap"><table><thead><tr><th>Mã đơn</th><th>Ngày</th><th>Tổng</th><th>Đã trả</th></tr></thead>
        <tbody>{saleRows.map((s) => <tr key={s.id}><td><Link href={`/sales/${s.id}`}>{s.code}</Link></td><td>{fmtDate(s.deliveryDate)}</td><td>{vnd(s.total)}</td><td>{vnd(s.paid)}</td></tr>)}</tbody></table></div>
      <h2>Lịch sử sửa chữa</h2>
      <div className="tablewrap"><table><thead><tr><th>Mã phiếu</th><th>Lỗi</th><th>Trạng thái</th><th>Bảo hành?</th><th>Hẹn trả</th></tr></thead>
        <tbody>{repairRows.map((r) => <tr key={r.id}><td><Link href={`/repairs/${r.id}`}>{r.code}</Link></td><td>{r.issue}</td><td>{r.status}</td><td>{r.isWarranty ? "Có" : "Tính tiền"}</td><td>{fmtDate(r.dueDate)}</td></tr>)}</tbody></table></div>
    </>
  );
}
