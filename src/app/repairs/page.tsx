import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, repairs } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate, vnd } from "@/lib/utils";
import { createRepairAction } from "../actions";
import { Flash } from "../ui";
export const dynamic = "force-dynamic";
import { STATUS_LABEL } from "@/lib/labels";
export default async function RepairsPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string; customerPhone?: string; warrantyCode?: string }> }) {
  await requireSession();
  const sp = await searchParams;
  const db = getDb();
  const rows = await db.select({ r: repairs, customer: customers.name, phone: customers.phone })
    .from(repairs).innerJoin(customers, eq(repairs.customerId, customers.id))
    .orderBy(desc(repairs.id)).limit(100);
  return (
    <>
      <h1>Sửa chữa / bảo hành</h1><Flash searchParams={sp} />
      <div className="card"><h2>Tiếp nhận máy sửa</h2>
        <form action={createRepairAction}>
          <div className="formgrid">
            <div><label>Tên khách *</label><input name="customerName" required /></div>
            <div><label>Số điện thoại *</label><input name="customerPhone" required defaultValue={sp.customerPhone ?? ""} inputMode="tel" /></div>
            <div><label>Mã bảo hành (nếu mua tại shop)</label><input name="warrantyCode" defaultValue={sp.warrantyCode ?? ""} placeholder="BH-000001" /></div>
            <div><label>Hẹn trả</label><input name="dueDate" type="date" /></div>
          </div>
          <label>Máy ngoài shop (model/đặc điểm, nếu không có mã bảo hành)</label>
          <input name="externalMachine" placeholder="Ví dụ: máy cắt cỏ TQ 43cc, vỏ đỏ, không seri" />
          <label>Tình trạng / lỗi khách báo *</label><textarea name="issue" required />
          <div className="formgrid">
            <div><label>Tình trạng lúc nhận</label><input name="condition" placeholder="Trầy xước, thiếu nắp xăng..." /></div>
            <div><label>Phụ kiện kèm theo</label><input name="accessories" /></div>
            <div><label>Báo giá dự kiến (đ)</label><input name="quoteAmount" type="number" min={0} defaultValue={0} /></div>
            <div><label>Tiền công dự kiến (đ)</label><input name="laborCharge" type="number" min={0} defaultValue={0} /></div>
            <div><label>Cọc (đ)</label><input name="deposit" type="number" min={0} defaultValue={0} /></div>
            <div><label>Thợ phụ trách</label><input name="technicianName" /></div>
          </div>
          <label><input type="checkbox" name="isWarranty" /> Sửa bảo hành (không tính tiền phần được bảo hành)</label>
          <button>Tiếp nhận máy</button>
        </form>
      </div>
      <h2>Phiếu sửa</h2>
      <div className="tablewrap"><table><thead><tr><th>Mã phiếu</th><th>Khách</th><th>Lỗi</th><th>Trạng thái</th><th>Loại</th><th>Hẹn trả</th><th>Cọc</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.r.id}><td><Link href={`/repairs/${r.r.id}`}>{r.r.code}</Link></td>
          <td>{r.customer} ({r.phone})</td><td>{r.r.issue}</td><td>{STATUS_LABEL[r.r.status]}</td>
          <td>{r.r.isWarranty ? <span className="badge ok">Bảo hành</span> : "Tính tiền"}</td><td>{fmtDate(r.r.dueDate)}</td><td>{vnd(r.r.deposit)}</td></tr>)}</tbody></table></div>
    </>
  );
}
