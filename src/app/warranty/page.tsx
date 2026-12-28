import Link from "next/link";
import { desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, products, repairs, units, warranties } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate } from "@/lib/utils";
export const dynamic = "force-dynamic";
export default async function WarrantyPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSession();
  const { q } = await searchParams;
  const db = getDb();
  const query = (q ?? "").trim();
  const rows = query ? await db.select({
    w: warranties, unitCode: units.code, serialNo: units.serialNo, product: products.name,
    customer: customers.name, phone: customers.phone, customerId: customers.id,
  }).from(warranties)
    .innerJoin(units, eq(warranties.unitId, units.id))
    .innerJoin(products, eq(units.productId, products.id))
    .innerJoin(customers, eq(warranties.customerId, customers.id))
    .where(or(
      ilike(customers.phone, `%${query}%`), ilike(customers.name, `%${query}%`),
      ilike(warranties.code, `%${query}%`), ilike(units.code, `%${query}%`),
      ilike(units.serialNo, `%${query}%`), ilike(products.name, `%${query}%`),
    )).orderBy(desc(warranties.id)).limit(50) : [];
  const todayStr = new Date().toISOString().slice(0, 10);
  const repairRows = rows.length ? await db.select().from(repairs).orderBy(desc(repairs.id)) : [];
  return (
    <>
      <h1>Tra bảo hành</h1>
      <form method="get" className="card">
        <label>Số điện thoại, tên khách, mã bảo hành (BH-...), mã máy (MAY-...) hoặc seri hãng nếu có</label>
        <input name="q" defaultValue={query} placeholder="Ví dụ: 0901234567 hoặc BH-000001" autoFocus />
        <button>Tìm bảo hành</button>
      </form>
      {query && rows.length === 0 && <p className="muted">Không tìm thấy hồ sơ bảo hành khớp “{query}”.</p>}
      {rows.map((r) => {
        const history = repairRows.filter((x) => x.warrantyId === r.w.id || x.unitId === r.w.unitId);
        return (
          <div className="card" key={r.w.id}>
            <h2>{r.w.code} — {r.product} {r.w.endDate >= todayStr ? <span className="badge ok">Còn bảo hành</span> : <span className="badge bad">Hết bảo hành</span>}</h2>
            <p>Khách: <Link href={`/customers/${r.customerId}`}>{r.customer}</Link> — {r.phone}</p>
            <p>Mã máy: {r.unitCode}{r.serialNo ? ` · Seri hãng: ${r.serialNo}` : " · Không có seri hãng"}</p>
            <p>Mua/giao: {fmtDate(r.w.startDate)} · Hết bảo hành: <strong>{fmtDate(r.w.endDate)}</strong></p>
            {r.w.accessories && <p>Phụ kiện giao kèm: {r.w.accessories}</p>}
            {r.w.identifyingNotes && <p>Đặc điểm nhận dạng: {r.w.identifyingNotes}</p>}
            {r.w.terms && <p className="muted">{r.w.terms}</p>}
            {history.length > 0 && <p>Lịch sử sửa: {history.map((h) => <span key={h.id}><Link href={`/repairs/${h.id}`}>{h.code}</Link> ({h.status}) </span>)}</p>}
            <p><Link href={`/repairs?customerPhone=${r.phone}&warrantyCode=${r.w.code}`}>Tạo phiếu sửa cho máy này</Link></p>
          </div>
        );
      })}
    </>
  );
}
