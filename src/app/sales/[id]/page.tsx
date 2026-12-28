import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { customers, products, saleItems, sales, units, warranties } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate, vnd } from "@/lib/utils";
import { Flash, PrintButton } from "../../ui";

export const dynamic = "force-dynamic";

export default async function SaleDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; error?: string }> }) {
  await requireSession(["owner", "sales"]);
  const { id } = await params;
  const sp = await searchParams;
  const db = getDb();
  const [sale] = await db.select().from(sales).where(eq(sales.id, Number(id)));
  if (!sale) notFound();
  const [customer] = sale.customerId ? await db.select().from(customers).where(eq(customers.id, sale.customerId)) : [null];
  const items = await db.select({ i: saleItems, product: products.name, sku: products.sku, unitCode: units.code, serialNo: units.serialNo })
    .from(saleItems).innerJoin(products, eq(saleItems.productId, products.id))
    .leftJoin(units, eq(saleItems.unitId, units.id)).where(eq(saleItems.saleId, sale.id));
  const warrantyRows = await db.select({ w: warranties, unitCode: units.code, serialNo: units.serialNo })
    .from(warranties).innerJoin(units, eq(warranties.unitId, units.id)).where(eq(warranties.saleId, sale.id));
  return (
    <>
      <Flash searchParams={sp} />
      <div className="card">
        <h1>Phiếu bán hàng {sale.code}</h1>
        <p>Ngày giao: <strong>{fmtDate(sale.deliveryDate)}</strong>
          {customer && <> · Khách: <strong>{customer.name}</strong> — {customer.phone}{customer.address ? ` — ${customer.address}` : ""}</>}
        </p>
        <div className="tablewrap"><table><thead><tr><th>Hàng</th><th>Mã máy/seri</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>
          <tbody>{items.map((r) => <tr key={r.i.id}><td>{r.sku} — {r.product}</td><td>{r.unitCode ?? "—"}{r.serialNo ? ` / seri ${r.serialNo}` : ""}</td>
            <td>{r.i.qty}</td><td>{vnd(r.i.unitPrice)}</td><td>{vnd(r.i.qty * r.i.unitPrice)}</td></tr>)}</tbody></table></div>
        <p>Tạm tính: {vnd(sale.subtotal)} · Giảm giá: {vnd(sale.discount)} · <strong>Tổng: {vnd(sale.total)}</strong> · Đã trả: {vnd(sale.paid)}
          {sale.total - sale.paid > 0 && <> · <strong>Còn nợ: {vnd(sale.total - sale.paid)}</strong></>}</p>
        {sale.notes && <p className="muted">Ghi chú: {sale.notes}</p>}
        <PrintButton label="In phiếu bán / bảo hành" />
      </div>
      {warrantyRows.map((r) => (
        <div className="card" key={r.w.id}>
          <h2>Phiếu bảo hành {r.w.code}</h2>
          <p>Máy: <strong>{r.unitCode}</strong>{r.serialNo ? ` · Seri hãng: ${r.serialNo}` : " · Không có seri hãng, nhận diện bằng mã bảo hành + SĐT khách"}</p>
          <p>Khách: <strong>{customer?.name}</strong> — {customer?.phone}</p>
          <p>Bảo hành từ <strong>{fmtDate(r.w.startDate)}</strong> đến <strong>{fmtDate(r.w.endDate)}</strong></p>
          {r.w.accessories && <p>Phụ kiện giao kèm: {r.w.accessories}</p>}
          {r.w.identifyingNotes && <p>Đặc điểm nhận dạng: {r.w.identifyingNotes}</p>}
          {r.w.terms && <p className="muted">{r.w.terms}</p>}
          <p className="muted">Tra bảo hành bằng SĐT hoặc mã {r.w.code}.</p>
        </div>
      ))}
    </>
  );
}
