import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { products, stockMoves, suppliers, units } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { fmtDate, vnd } from "@/lib/utils";
import { adjustStockAction, createSupplierAction, reverseMoveAction, stockInMachineAction, stockInPartAction } from "../actions";
import { Flash } from "../ui";

export const dynamic = "force-dynamic";
const MOVE_LABEL: Record<string, string> = { in: "Nhập", out: "Xuất", sale: "Bán", repair_use: "Xuất sửa", adjust: "Điều chỉnh", reversal: "Đảo" };
const STATUS_LABEL: Record<string, string> = { in_stock: "Đang tồn", sold: "Đã bán", in_repair: "Đang sửa", returned: "Đã trả/đảo" };

export default async function StockPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const session = await requireSession(["owner", "sales"]);
  const sp = await searchParams;
  const db = getDb();
  const [machines, parts, supplierRows, unitRows, moves] = await Promise.all([
    db.select().from(products).where(eq(products.kind, "machine")).orderBy(asc(products.name)),
    db.select().from(products).where(eq(products.kind, "part")).orderBy(asc(products.name)),
    db.select().from(suppliers).orderBy(asc(suppliers.name)),
    db.select({ u: units, product: products.name }).from(units).innerJoin(products, eq(units.productId, products.id)).orderBy(desc(units.id)).limit(100),
    db.select({ m: stockMoves, product: products.name, sku: products.sku }).from(stockMoves)
      .innerJoin(products, eq(stockMoves.productId, products.id)).orderBy(desc(stockMoves.id)).limit(100),
  ]);
  return (
    <>
      <h1>Kho hàng</h1><Flash searchParams={sp} />
      <div className="grid">
        <div className="card"><h2>Nhập máy (từng chiếc, mã nội bộ tự sinh)</h2>
          <form action={stockInMachineAction}>
            <label>Máy</label><select name="productId" required>{machines.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}</select>
            <div className="formgrid">
              <div><label>Số lượng</label><input name="qty" type="number" min={1} defaultValue={1} /></div>
              <div><label>Giá vốn mỗi máy (đ)</label><input name="cost" type="number" min={0} required /></div>
              <div><label>Seri hãng (tùy chọn, khi nhập 1 máy)</label><input name="serialNo" /></div>
              <div><label>Mã vạch (tùy chọn)</label><input name="barcode" /></div>
              <div><label>Nhà cung cấp</label><select name="supplierId"><option value="">—</option>{supplierRows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            </div>
            <label>Phụ kiện kèm theo</label><input name="accessories" placeholder="Lam, xích, tuýp bugi..." />
            <label>Đặc điểm nhận dạng</label><input name="identifyingNotes" />
            <button>Nhập máy vào kho</button>
          </form>
        </div>
        <div className="card"><h2>Nhập phụ tùng</h2>
          <form action={stockInPartAction}>
            <label>Phụ tùng</label><select name="productId" required>{parts.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name} (tồn {p.stockQty})</option>)}</select>
            <div className="formgrid">
              <div><label>Số lượng</label><input name="qty" type="number" min={1} required /></div>
              <div><label>Đơn giá vốn (đ)</label><input name="cost" type="number" min={0} required /></div>
            </div>
            <button>Nhập phụ tùng</button>
          </form>
          <h2>Thêm nhà cung cấp</h2>
          <form action={createSupplierAction}>
            <label>Tên</label><input name="name" required />
            <label>SĐT</label><input name="phone" />
            <button className="secondary">Thêm nhà cung cấp</button>
          </form>
        </div>
        {session.role === "owner" && (
          <div className="card"><h2>Điều chỉnh tồn phụ tùng (kiểm kê)</h2>
            <form action={adjustStockAction}>
              <label>Phụ tùng</label><select name="productId" required>{parts.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name} (tồn {p.stockQty})</option>)}</select>
              <label>Số chênh lệch (+ thừa / − thiếu)</label><input name="delta" type="number" required />
              <label>Lý do</label><input name="reason" required placeholder="Kiểm kê ngày..." />
              <button> Ghi điều chỉnh</button>
            </form>
            <p className="muted">Điều chỉnh ghi dòng mới vào sổ kho, không sửa số cũ.</p>
          </div>
        )}
      </div>

      <h2>Máy từng chiếc</h2>
      <div className="tablewrap"><table><thead><tr><th>Mã nội bộ</th><th>Máy</th><th>Seri hãng</th><th>Trạng thái</th>{session.role === "owner" && <th>Giá vốn</th>}<th>Ngày nhập</th></tr></thead>
        <tbody>{unitRows.map((r) => <tr key={r.u.id}><td>{r.u.code}</td><td>{r.product}</td><td>{r.u.serialNo ?? "—"}</td>
          <td><span className={`badge ${r.u.status === "in_stock" ? "ok" : ""}`}>{STATUS_LABEL[r.u.status]}</span></td>
          {session.role === "owner" && <td>{vnd(r.u.cost)}</td>}<td>{fmtDate(r.u.receivedAt)}</td></tr>)}</tbody></table></div>

      <h2>Tồn phụ tùng</h2>
      <div className="tablewrap"><table><thead><tr><th>SKU</th><th>Phụ tùng</th><th>Tồn</th><th>Tối thiểu</th>{session.role === "owner" && <><th>Giá vốn BQ</th><th>Giá trị tồn</th></>}</tr></thead>
        <tbody>{parts.map((p) => <tr key={p.id}><td>{p.sku}</td><td>{p.name}</td>
          <td>{p.stockQty <= p.minStock ? <span className="badge warn">{p.stockQty}</span> : p.stockQty}</td><td>{p.minStock}</td>
          {session.role === "owner" && <><td>{vnd(p.avgCost)}</td><td>{vnd(p.stockQty * p.avgCost)}</td></>}</tr>)}</tbody></table></div>

      <h2>Sổ kho (append-only, 100 dòng gần nhất)</h2>
      <div className="tablewrap"><table><thead><tr><th>#</th><th>Thời gian</th><th>Loại</th><th>Hàng</th><th>SL</th>{session.role === "owner" && <th>Đơn giá vốn</th>}<th>Chứng từ/lý do</th>{session.role === "owner" && <th></th>}</tr></thead>
        <tbody>{moves.map((r) => <tr key={r.m.id}><td>{r.m.id}</td><td>{r.m.createdAt.toLocaleString("vi-VN")}</td>
          <td>{MOVE_LABEL[r.m.type]}</td><td>{r.sku} — {r.product}{r.m.unitId ? ` (máy #${r.m.unitId})` : ""}</td>
          <td>{r.m.qty > 0 ? `+${r.m.qty}` : r.m.qty}</td>{session.role === "owner" && <td>{vnd(r.m.unitCost)}</td>}
          <td>{[r.m.refType, r.m.refId, r.m.reason].filter(Boolean).join(" · ") || "—"}</td>
          {session.role === "owner" && <td>{r.m.type !== "reversal" && (
            <form action={reverseMoveAction} className="inline"><input type="hidden" name="moveId" value={r.m.id} />
              <input name="reason" placeholder="Lý do đảo" style={{ width: 130, display: "inline-block" }} />
              <button className="secondary" style={{ margin: 0 }}>Đảo</button></form>)}</td>}
        </tr>)}</tbody></table></div>
    </>
  );
}
