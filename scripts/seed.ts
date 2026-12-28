import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as s from "../src/db/schema";
import { hashPassword } from "../src/lib/auth";
import { addMonths, nextCode, today } from "../src/lib/utils";

/**
 * Seed: tạo tài khoản chủ shop từ SEED_* và dữ liệu mẫu để thử.
 * Chạy lại nhiều lần không nhân bản dữ liệu mẫu (kiểm tra theo email/SKU).
 * Đặt SEED_SAMPLE=0 nếu chỉ muốn tạo tài khoản chủ shop, không dữ liệu mẫu.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL (xem README).");
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema: s });

  const email = (process.env.SEED_OWNER_EMAIL ?? "owner@example.com").toLowerCase();
  const password = process.env.SEED_OWNER_PASSWORD ?? "doi-mat-khau-nay";
  let [owner] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (!owner) {
    [owner] = await db.insert(s.users).values({
      name: process.env.SEED_OWNER_NAME ?? "Chủ shop", email,
      passwordHash: hashPassword(password), role: "owner",
    }).returning();
    console.log(`Đã tạo tài khoản chủ shop: ${email} (hãy đổi mật khẩu sau khi đăng nhập)`);
  } else {
    console.log(`Tài khoản chủ shop đã tồn tại: ${email}`);
  }

  if (process.env.SEED_SAMPLE !== "0") {
    const [existing] = await db.select().from(s.products).where(eq(s.products.sku, "MAY-MS180"));
    if (existing) {
      console.log("Dữ liệu mẫu đã có, bỏ qua.");
    } else {
      await db.transaction(async (tx) => {
        const [brand] = await tx.insert(s.brands).values({ name: "STIHL" }).onConflictDoNothing().returning();
        const brandId = brand?.id ?? (await tx.select().from(s.brands).where(eq(s.brands.name, "STIHL")))[0].id;
        const [model] = await tx.insert(s.models).values({ brandId, name: "MS 180", warrantyMonths: 12 }).returning();
        const [supplier] = await tx.insert(s.suppliers).values({ name: "Nhà cung cấp mẫu", phone: "0900000000" }).returning();
        const [machine] = await tx.insert(s.products).values({
          kind: "machine", sku: "MAY-MS180", name: "Máy cưa STIHL MS 180", brandId, modelId: model.id, salePrice: 5_200_000,
        }).returning();
        const [plug] = await tx.insert(s.products).values({
          kind: "part", sku: "PT-BUGI-L7T", name: "Bugi L7T", oemCode: "0000 400 7000", salePrice: 45_000, minStock: 10, stockQty: 20, avgCost: 28_000,
        }).returning();
        const [chain] = await tx.insert(s.products).values({
          kind: "part", sku: "PT-XICH-325", name: "Xích cưa 325", salePrice: 320_000, minStock: 5, stockQty: 8, avgCost: 210_000,
        }).returning();
        await tx.insert(s.compatibility).values([
          { partId: plug.id, modelId: model.id }, { partId: chain.id, modelId: model.id },
        ]);
        await tx.insert(s.stockMoves).values([
          { productId: plug.id, type: "in", qty: 20, unitCost: 28_000, refType: "seed", createdBy: owner.id },
          { productId: chain.id, type: "in", qty: 8, unitCost: 210_000, refType: "seed", createdBy: owner.id },
        ]);
        // 3 máy tồn + 1 máy đã bán mẫu (không seri hãng) + 1 phiếu sửa mẫu
        const unitIds: number[] = [];
        for (let i = 0; i < 4; i++) {
          const code = await nextCode(tx, "unit", "MAY");
          const [unit] = await tx.insert(s.units).values({
            code, productId: machine.id, cost: 4_300_000, supplierId: supplier.id,
            accessories: "Lam, xích, tuýp bugi",
          }).returning();
          unitIds.push(unit.id);
          await tx.insert(s.stockMoves).values({ productId: machine.id, unitId: unit.id, type: "in", qty: 1, unitCost: 4_300_000, refType: "seed", createdBy: owner.id });
        }
        const [customer] = await tx.insert(s.customers).values({ name: "Khách mẫu", phone: "0901234567", address: "Địa chỉ mẫu" })
          .onConflictDoNothing().returning();
        const customerId = customer?.id ?? (await tx.select().from(s.customers).where(eq(s.customers.phone, "0901234567")))[0].id;
        const saleCode = await nextCode(tx, "sale", "HD");
        const [sale] = await tx.insert(s.sales).values({
          code: saleCode, customerId, subtotal: 5_200_000, total: 5_200_000, paid: 5_200_000,
          paymentMethod: "cash", deliveryDate: today(), createdBy: owner.id,
        }).returning();
        await tx.update(s.units).set({ status: "sold" }).where(eq(s.units.id, unitIds[0]));
        await tx.insert(s.saleItems).values({ saleId: sale.id, productId: machine.id, unitId: unitIds[0], qty: 1, unitPrice: 5_200_000, unitCost: 4_300_000 });
        await tx.insert(s.stockMoves).values({ productId: machine.id, unitId: unitIds[0], type: "sale", qty: -1, unitCost: 4_300_000, refType: "sale", refId: sale.id, createdBy: owner.id });
        const warrantyCode = await nextCode(tx, "warranty", "BH");
        const [warranty] = await tx.insert(s.warranties).values({
          code: warrantyCode, unitId: unitIds[0], customerId, saleId: sale.id,
          startDate: today(), endDate: addMonths(today(), 12),
          terms: "Bảo hành 12 tháng kể từ ngày giao.", accessories: "Lam, xích, tuýp bugi",
        }).returning();
        const repairCode = await nextCode(tx, "repair", "SC");
        await tx.insert(s.repairs).values({
          code: repairCode, customerId, unitId: unitIds[0], warrantyId: warranty.id,
          issue: "Máy khó nổ (phiếu sửa mẫu)", isWarranty: true, status: "checking", createdBy: owner.id,
        });
        console.log("Đã tạo dữ liệu mẫu: hãng/model/máy/phụ tùng/khách/đơn bán/bảo hành/phiếu sửa.");
      });
    }
  }
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
