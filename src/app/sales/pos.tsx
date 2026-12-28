"use client";
import { useState } from "react";
import { createSaleAction } from "../actions";

interface Unit { id: number; code: string; product: string; serialNo: string | null; salePrice: number }
interface Part { id: number; sku: string; name: string; stockQty: number; salePrice: number; kind: string }
const vnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + "đ";

export default function Pos({ units, parts }: { units: Unit[]; parts: Part[] }) {
  const [selected, setSelected] = useState<number[]>([]);
  const [rows, setRows] = useState<{ partId: number; qty: number }[]>([{ partId: 0, qty: 1 }]);
  const machineTotal = units.filter((u) => selected.includes(u.id)).reduce((s, u) => s + u.salePrice, 0);
  const partTotal = rows.reduce((s, r) => s + (parts.find((p) => p.id === r.partId)?.salePrice ?? 0) * r.qty, 0);
  return (
    <form action={createSaleAction}>
      <h2>1. Chọn máy (mỗi máy một mã nội bộ, không cần seri hãng)</h2>
      {units.length === 0 ? <p className="muted">Không có máy trong kho. Nhập máy ở mục Kho trước.</p> : (
        <div className="tablewrap"><table><thead><tr><th></th><th>Mã máy</th><th>Tên máy</th><th>Seri hãng</th><th>Giá bán (đ)</th></tr></thead>
          <tbody>{units.map((u) => (
            <tr key={u.id}>
              <td><input type="checkbox" name="unitIds" value={u.id} checked={selected.includes(u.id)}
                onChange={(e) => setSelected(e.target.checked ? [...selected, u.id] : selected.filter((id) => id !== u.id))} /></td>
              <td>{u.code}</td><td>{u.product}</td><td>{u.serialNo ?? "—"}</td>
              <td><input name={`unitPrice_${u.id}`} type="number" min={0} defaultValue={u.salePrice} style={{ width: 150 }} /></td>
            </tr>))}</tbody></table></div>
      )}
      <h2>2. Phụ tùng / dịch vụ kèm theo</h2>
      {rows.map((row, i) => (
        <div className="formgrid" key={i}>
          <div><label>Hàng</label>
            <select name="partId" value={row.partId} onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, partId: Number(e.target.value) } : r))}>
              <option value={0}>— Không chọn —</option>
              {parts.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name} ({p.kind === "service" ? "dịch vụ" : `tồn ${p.stockQty}`}, {vnd(p.salePrice)})</option>)}
            </select></div>
          <div><label>Số lượng</label>
            <input name="partQty" type="number" min={0} value={row.qty}
              onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, qty: Number(e.target.value) } : r))} /></div>
        </div>
      ))}
      <button type="button" className="secondary" onClick={() => setRows([...rows, { partId: 0, qty: 1 }])}>+ Thêm dòng phụ tùng</button>

      <h2>3. Khách hàng {selected.length > 0 && "(bắt buộc khi bán máy — để tra bảo hành)"}</h2>
      <div className="formgrid">
        <div><label>Tên khách</label><input name="customerName" required={selected.length > 0} /></div>
        <div><label>Số điện thoại</label><input name="customerPhone" required={selected.length > 0} inputMode="tel" /></div>
        <div><label>Địa chỉ (tùy chọn)</label><input name="customerAddress" /></div>
        <div><label>Zalo (tùy chọn)</label><input name="customerZalo" /></div>
        <div><label>Ngày giao máy</label><input name="deliveryDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></div>
      </div>
      <label>Phụ kiện giao kèm</label><input name="accessories" placeholder="Lam, xích, sách hướng dẫn..." />
      <label>Đặc điểm nhận dạng máy</label><input name="identifyingNotes" placeholder="Vết xước, tem, màu..." />
      <label>Điều kiện bảo hành</label><textarea name="warrantyTerms" defaultValue="Bảo hành theo thời hạn ghi trên phiếu, không bảo hành hư hỏng do va đập, dùng sai nhiên liệu/dầu nhớt, tự ý tháo sửa." />

      <h2>4. Thanh toán</h2>
      <p>Tạm tính: <strong>{vnd(machineTotal + partTotal)}</strong> (chưa trừ giảm giá)</p>
      <div className="formgrid">
        <div><label>Giảm giá (đ)</label><input name="discount" type="number" min={0} defaultValue={0} /></div>
        <div><label>Khách trả / cọc (đ, để trống = trả đủ)</label><input name="paid" type="number" min={0} /></div>
        <div><label>Hình thức</label><select name="paymentMethod"><option value="cash">Tiền mặt</option><option value="transfer">Chuyển khoản</option><option value="deposit">Đặt cọc</option></select></div>
      </div>
      <label>Ghi chú</label><input name="notes" />
      <button type="submit">Hoàn tất bán hàng &amp; tạo bảo hành</button>
    </form>
  );
}
