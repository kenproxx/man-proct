import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { brands, compatibility, models, products } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { vnd } from "@/lib/utils";
import { addCompatibilityAction, createBrandAction, createModelAction, createProductAction, removeCompatibilityAction } from "../actions";
import { Flash } from "../ui";

export const dynamic = "force-dynamic";
const KIND: Record<string, string> = { machine: "Máy", part: "Phụ tùng", service: "Dịch vụ/công" };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const session = await requireSession(["owner", "sales"]);
  const sp = await searchParams;
  const db = getDb();
  const [brandRows, modelRows, productRows, compatRows] = await Promise.all([
    db.select().from(brands).orderBy(asc(brands.name)),
    db.select({ m: models, brand: brands.name }).from(models).leftJoin(brands, eq(models.brandId, brands.id)).orderBy(asc(models.name)),
    db.select({ p: products, brand: brands.name, model: models.name }).from(products)
      .leftJoin(brands, eq(products.brandId, brands.id)).leftJoin(models, eq(products.modelId, models.id))
      .orderBy(asc(products.kind), asc(products.name)),
    db.select({ partId: compatibility.partId, modelId: compatibility.modelId, part: products.name, model: models.name })
      .from(compatibility).innerJoin(products, eq(compatibility.partId, products.id)).innerJoin(models, eq(compatibility.modelId, models.id)),
  ]);
  const parts = productRows.filter((r) => r.p.kind === "part");
  return (
    <>
      <h1>Danh mục</h1><Flash searchParams={sp} />
      <div className="grid">
        <div className="card"><h2>Thêm hãng</h2>
          <form action={createBrandAction}><label>Tên hãng</label><input name="name" required placeholder="STIHL, Husqvarna..." /><button>Thêm hãng</button></form>
          <p className="muted">{brandRows.map((b) => b.name).join(" · ") || "Chưa có hãng"}</p>
        </div>
        <div className="card"><h2>Thêm model máy</h2>
          <form action={createModelAction}>
            <label>Tên model</label><input name="name" required placeholder="MS 180, 143R-II..." />
            <label>Hãng</label><select name="brandId"><option value="">—</option>{brandRows.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <label>Bảo hành (tháng)</label><input name="warrantyMonths" type="number" defaultValue={12} min={0} />
            <button>Thêm model</button>
          </form>
        </div>
        <div className="card"><h2>Thêm sản phẩm</h2>
          <form action={createProductAction}>
            <label>Loại</label><select name="kind"><option value="machine">Máy</option><option value="part">Phụ tùng</option><option value="service">Dịch vụ/công sửa</option></select>
            <label>SKU</label><input name="sku" required placeholder="MAY-MS180 / PT-BUGI-L7T" />
            <label>Tên</label><input name="name" required />
            <div className="formgrid">
              <div><label>Hãng</label><select name="brandId"><option value="">—</option>{brandRows.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
              <div><label>Model (nếu là máy)</label><select name="modelId"><option value="">—</option>{modelRows.map((r) => <option key={r.m.id} value={r.m.id}>{r.brand ? `${r.brand} ` : ""}{r.m.name}</option>)}</select></div>
              <div><label>Mã OEM</label><input name="oemCode" /></div>
              <div><label>Mã thay thế</label><input name="substituteCode" /></div>
              <div><label>Giá bán (đ)</label><input name="salePrice" type="number" min={0} defaultValue={0} /></div>
              <div><label>Tồn tối thiểu (phụ tùng)</label><input name="minStock" type="number" min={0} defaultValue={0} /></div>
            </div>
            <button>Thêm sản phẩm</button>
          </form>
        </div>
        <div className="card"><h2>Tương thích phụ tùng ↔ model</h2>
          <form action={addCompatibilityAction}>
            <label>Phụ tùng</label><select name="partId" required>{parts.map((r) => <option key={r.p.id} value={r.p.id}>{r.p.sku} — {r.p.name}</option>)}</select>
            <label>Dùng được cho model</label><select name="modelId" required>{modelRows.map((r) => <option key={r.m.id} value={r.m.id}>{r.brand ? `${r.brand} ` : ""}{r.m.name}</option>)}</select>
            <button>Gắn tương thích</button>
          </form>
        </div>
      </div>

      <h2>Model máy</h2>
      <div className="tablewrap"><table><thead><tr><th>Hãng</th><th>Model</th><th>Bảo hành</th><th>Phụ tùng tương thích</th></tr></thead>
        <tbody>{modelRows.map((r) => <tr key={r.m.id}><td>{r.brand ?? "—"}</td><td>{r.m.name}</td><td>{r.m.warrantyMonths} tháng</td>
          <td>{compatRows.filter((c) => c.modelId === r.m.id).map((c) => c.part).join(", ") || "—"}</td></tr>)}</tbody></table></div>

      <h2>Sản phẩm</h2>
      <div className="tablewrap"><table><thead><tr><th>SKU</th><th>Tên</th><th>Loại</th><th>Hãng/Model</th><th>OEM / thay thế</th><th>Giá bán</th>{session.role === "owner" && <th>Giá vốn BQ</th>}<th>Tồn PT</th><th>Dùng cho model</th></tr></thead>
        <tbody>{productRows.map((r) => <tr key={r.p.id}><td>{r.p.sku}</td><td>{r.p.name}</td><td>{KIND[r.p.kind]}</td>
          <td>{[r.brand, r.model].filter(Boolean).join(" / ") || "—"}</td><td>{[r.p.oemCode, r.p.substituteCode].filter(Boolean).join(" / ") || "—"}</td>
          <td>{vnd(r.p.salePrice)}</td>{session.role === "owner" && <td>{r.p.kind === "part" ? vnd(r.p.avgCost) : "theo từng máy"}</td>}
          <td>{r.p.kind === "part" ? r.p.stockQty : "—"}</td>
          <td>{compatRows.filter((c) => c.partId === r.p.id).map((c) => (
            <span key={c.modelId} style={{ marginRight: 6 }}>{c.model}
              <form action={removeCompatibilityAction} className="inline"><input type="hidden" name="partId" value={c.partId} /><input type="hidden" name="modelId" value={c.modelId} />
              <button className="secondary" style={{ margin: 0, padding: "0 6px" }} title="Bỏ tương thích">×</button></form>
            </span>))}</td></tr>)}</tbody></table></div>
    </>
  );
}
