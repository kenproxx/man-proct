import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLog, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { importCsvAction } from "../actions";
import { Flash } from "../ui";
export const dynamic = "force-dynamic";
export default async function DataPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const session = await requireSession(["owner", "sales"]);
  const sp = await searchParams;
  const logs = session.role === "owner"
    ? await getDb().select({ a: auditLog, user: users.name }).from(auditLog)
        .leftJoin(users, eq(auditLog.userId, users.id)).orderBy(desc(auditLog.id)).limit(100)
    : [];
  return (
    <>
      <h1>Dữ liệu: nhập / xuất / sao lưu</h1><Flash searchParams={sp} />
      <div className="card"><h2>Xuất dữ liệu (CSV mở bằng Excel)</h2>
        <p>
          <a className="btn secondary" href="/api/export/products">Danh mục sản phẩm</a>{" "}
          <a className="btn secondary" href="/api/export/stock">Tồn kho</a>{" "}
          <a className="btn secondary" href="/api/export/customers">Khách hàng</a>{" "}
          {session.role === "owner" && <a className="btn" href="/api/export/backup">Sao lưu toàn bộ (JSON)</a>}
        </p>
        <p className="muted">Nên tải bản sao lưu toàn bộ về máy/Drive mỗi tuần. Neon gói Free chỉ khôi phục được 6 giờ gần nhất.</p>
      </div>
      <div className="card"><h2>Nhập CSV</h2>
        <p className="muted">Sản phẩm: cột <code>kind,sku,name,oem_code,substitute_code,sale_price,min_stock</code> (kind = machine/part/service).
          Khách hàng: cột <code>name,phone,address,zalo</code>. Dòng trùng SKU/SĐT sẽ bị bỏ qua.</p>
        <form action={importCsvAction}>
          <label>Loại dữ liệu</label>
          <select name="kind"><option value="products">Sản phẩm</option><option value="customers">Khách hàng</option></select>
          <label>Chọn file CSV</label><input name="file" type="file" accept=".csv,text/csv" />
          <label>Hoặc dán nội dung CSV</label><textarea name="csv" placeholder={"kind,sku,name,oem_code,substitute_code,sale_price,min_stock\npart,PT-BUGI,Bugi L7T,,,,45000,10"} />
          <button>Nhập dữ liệu</button>
        </form>
      </div>
      {session.role === "owner" && <>
        <h2>Nhật ký thao tác (100 dòng gần nhất)</h2>
        <div className="tablewrap"><table><thead><tr><th>Thời gian</th><th>Người</th><th>Thao tác</th><th>Đối tượng</th><th>Chi tiết</th></tr></thead>
          <tbody>{logs.map((r) => <tr key={r.a.id}><td>{r.a.createdAt.toLocaleString("vi-VN")}</td><td>{r.user ?? "—"}</td>
            <td>{r.a.action}</td><td>{r.a.entity}{r.a.entityId ? ` #${r.a.entityId}` : ""}</td><td>{r.a.detail ?? "—"}</td></tr>)}</tbody></table></div>
      </>}
    </>
  );
}
