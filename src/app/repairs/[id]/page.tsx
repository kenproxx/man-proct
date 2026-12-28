import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { customers, products, repairItems, repairs, units, warranties } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate, vnd } from "@/lib/utils";
import { addRepairPartAction, confirmRepairPartAction, removeRepairPartAction, updateRepairAction } from "../../actions";
import { Flash, PrintButton } from "../../ui";
import { STATUS_LABEL } from "@/lib/labels";

export const dynamic = "force-dynamic";

export default async function RepairDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; error?: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const db = getDb();
  const [repair] = await db.select().from(repairs).where(eq(repairs.id, Number(id)));
  if (!repair) notFound();
  const [customer] = await db.select().from(customers).where(eq(customers.id, repair.customerId));
  const [unit] = repair.unitId ? await db.select({ u: units, product: products.name }).from(units)
    .innerJoin(products, eq(units.productId, products.id)).where(eq(units.id, repair.unitId)) : [null];
  const [warranty] = repair.warrantyId ? await db.select().from(warranties).where(eq(warranties.id, repair.warrantyId)) : [null];
  const items = await db.select({ i: repairItems, product: products.name, sku: products.sku })
    .from(repairItems).innerJoin(products, eq(repairItems.productId, products.id)).where(eq(repairItems.repairId, repair.id));
  const parts = await db.select().from(products).where(eq(products.kind, "part")).orderBy(asc(products.name));
  const partsCharge = items.filter((r) => r.i.confirmed).reduce((s, r) => s + r.i.qty * r.i.unitPrice, 0);
  const partsCost = items.filter((r) => r.i.confirmed).reduce((s, r) => s + r.i.qty * r.i.unitCost, 0);
  const total = (repair.isWarranty ? 0 : repair.laborCharge) + partsCharge;
  const remaining = total - repair.deposit - repair.paid;
  return (
    <>
      <Flash searchParams={sp} />
      <div className="card">
        <h1>Phiếu sửa {repair.code} {repair.isWarranty && <span className="badge ok">Bảo hành</span>}</h1>
        <p>Khách: <strong>{customer?.name}</strong> — {customer?.phone}</p>
        <p>Máy: {unit ? `${unit.product} (${unit.u.code}${unit.u.serialNo ? `, seri ${unit.u.serialNo}` : ""})` : repair.externalMachine ?? "Máy ngoài shop"}
          {warranty && <> · Bảo hành {warranty.code} đến {fmtDate(warranty.endDate)}</>}</p>
        <p>Lỗi: {repair.issue}{repair.condition && <> · Tình trạng nhận: {repair.condition}</>}{repair.accessories && <> · Phụ kiện: {repair.accessories}</>}</p>
        <p>Trạng thái: <strong>{STATUS_LABEL[repair.status]}</strong> · Hẹn trả: {fmtDate(repair.dueDate)} · Thợ: {repair.technicianName ?? "—"}</p>
        <PrintButton label="In phiếu nhận/trả máy" />
      </div>

      <div className="card noprint"><h2>Cập nhật phiếu</h2>
        <form action={updateRepairAction}>
          <input type="hidden" name="id" value={repair.id} />
          <div className="formgrid">
            <div><label>Trạng thái</label><select name="status" defaultValue={repair.status}>
              {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div><label>Báo giá (đ)</label><input name="quoteAmount" type="number" min={0} defaultValue={repair.quoteAmount} /></div>
            <div><label>Tiền công (đ){repair.isWarranty ? " — bảo hành = 0" : ""}</label><input name="laborCharge" type="number" min={0} defaultValue={repair.laborCharge} disabled={repair.isWarranty} /></div>
            <div><label>Cọc (đ)</label><input name="deposit" type="number" min={0} defaultValue={repair.deposit} /></div>
            <div><label>Khách đã trả thêm (đ)</label><input name="paid" type="number" min={0} defaultValue={repair.paid} /></div>
            <div><label>Hẹn trả</label><input name="dueDate" type="date" defaultValue={repair.dueDate ?? ""} /></div>
            <div><label>Thợ phụ trách</label><input name="technicianName" defaultValue={repair.technicianName ?? ""} /></div>
          </div>
          <label><input type="checkbox" name="quoteApproved" defaultChecked={repair.quoteApproved} /> Khách đã duyệt báo giá</label>
          <label>Ghi chú</label><textarea name="notes" defaultValue={repair.notes ?? ""} />
          <button>Lưu cập nhật</button>
        </form>
      </div>

      <div className="card"><h2>Phụ tùng dùng cho phiếu sửa</h2>
        <p className="muted">Thêm dòng chỉ là dự kiến/báo giá, chưa trừ kho. Bấm “Xác nhận dùng” khi đã lắp thật — lúc đó mới trừ kho{repair.isWarranty ? ", khách không trả tiền phụ tùng bảo hành nhưng chi phí vẫn ghi nhận" : ""}.</p>
        <div className="tablewrap"><table><thead><tr><th>Phụ tùng</th><th>SL</th><th>Giá tính khách</th>{session.role === "owner" && <th>Giá vốn</th>}<th>Trạng thái</th><th className="noprint"></th></tr></thead>
          <tbody>{items.map((r) => <tr key={r.i.id}><td>{r.sku} — {r.product}</td><td>{r.i.qty}</td><td>{vnd(r.i.unitPrice)}</td>
            {session.role === "owner" && <td>{vnd(r.i.unitCost)}</td>}
            <td>{r.i.confirmed ? <span className="badge ok">Đã trừ kho</span> : <span className="badge warn">Chưa xác nhận</span>}</td>
            <td className="noprint nowrap">
              {!r.i.confirmed && <>
                <form action={confirmRepairPartAction} className="inline"><input type="hidden" name="itemId" value={r.i.id} /><button style={{ margin: 0 }}>Xác nhận dùng</button></form>{" "}
                <form action={removeRepairPartAction} className="inline"><input type="hidden" name="itemId" value={r.i.id} /><button className="secondary" style={{ margin: 0 }}>Bỏ</button></form>
              </>}
            </td></tr>)}</tbody></table></div>
        <form action={addRepairPartAction} className="noprint">
          <input type="hidden" name="repairId" value={repair.id} />
          <div className="formgrid">
            <div><label>Phụ tùng</label><select name="productId" required>{parts.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name} (tồn {p.stockQty}, {vnd(p.salePrice)})</option>)}</select></div>
            <div><label>Số lượng</label><input name="qty" type="number" min={1} defaultValue={1} /></div>
          </div>
          <button>Thêm phụ tùng dự kiến</button>
        </form>
        <p>Tiền phụ tùng tính khách: {vnd(partsCharge)} · Tiền công: {vnd(repair.isWarranty ? 0 : repair.laborCharge)} · <strong>Tổng: {vnd(total)}</strong>
          {" "}· Cọc: {vnd(repair.deposit)} · Đã trả: {vnd(repair.paid)} · <strong>Còn lại: {vnd(remaining)}</strong>
          {session.role === "owner" && <> · Chi phí phụ tùng (giá vốn): {vnd(partsCost)}</>}</p>
      </div>
    </>
  );
}
