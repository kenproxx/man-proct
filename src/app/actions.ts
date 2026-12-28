"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { brands, compatibility, customers, models, products, repairItems, repairs, saleItems, sales, stockMoves, suppliers, units, users, warranties } from "@/db/schema";
import { createSession, destroySession, hashPassword, requireSession, verifyPassword, type Role } from "@/lib/auth";
import { addMonths, audit, nextCode, num, optStr, parseCsv, str, today } from "@/lib/utils";

const back = (path: string, msg: string) => redirect(`${path}?msg=${encodeURIComponent(msg)}`);
const fail = (path: string, msg: string) => redirect(`${path}?error=${encodeURIComponent(msg)}`);

// ---------- Auth & users ----------
export async function loginAction(form: FormData) {
  const db = getDb();
  const email = str(form.get("email")).toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user || !user.active || !verifyPassword(str(form.get("password")), user.passwordHash)) fail("/login", "Sai email hoặc mật khẩu.");
  await createSession(user);
  redirect("/");
}
export async function logoutAction() { await destroySession(); redirect("/login"); }

export async function createUserAction(form: FormData) {
  const session = await requireSession(["owner"]);
  const db = getDb();
  const email = str(form.get("email")).toLowerCase();
  if (!email || str(form.get("password")).length < 6) fail("/users", "Email và mật khẩu tối thiểu 6 ký tự.");
  try {
    const [u] = await db.insert(users).values({ name: str(form.get("name")) || email, email, passwordHash: hashPassword(str(form.get("password"))), role: str(form.get("role")) as Role }).returning();
    await audit(db, session.uid, "create_user", "users", u.id, email);
  } catch { fail("/users", "Email đã tồn tại."); }
  revalidatePath("/users"); back("/users", "Đã tạo tài khoản.");
}
export async function toggleUserAction(form: FormData) {
  await requireSession(["owner"]);
  const db = getDb();
  const id = num(form.get("id"));
  await db.update(users).set({ active: sql`not ${users.active}` }).where(eq(users.id, id));
  revalidatePath("/users"); back("/users", "Đã cập nhật trạng thái tài khoản.");
}
export async function changePasswordAction(form: FormData) {
  const session = await requireSession();
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, session.uid));
  if (!user || !verifyPassword(str(form.get("current")), user.passwordHash)) fail("/users", "Mật khẩu hiện tại không đúng.");
  if (str(form.get("next")).length < 6) fail("/users", "Mật khẩu mới tối thiểu 6 ký tự.");
  await db.update(users).set({ passwordHash: hashPassword(str(form.get("next"))) }).where(eq(users.id, session.uid));
  back("/users", "Đã đổi mật khẩu.");
}

// ---------- Catalog ----------
export async function createBrandAction(form: FormData) {
  await requireSession(["owner", "sales"]);
  const db = getDb();
  try { await db.insert(brands).values({ name: str(form.get("name")) }); } catch { fail("/catalog", "Hãng đã tồn tại."); }
  revalidatePath("/catalog"); back("/catalog", "Đã thêm hãng.");
}
export async function createModelAction(form: FormData) {
  await requireSession(["owner", "sales"]);
  const db = getDb();
  await db.insert(models).values({ name: str(form.get("name")), brandId: num(form.get("brandId")) || null, warrantyMonths: num(form.get("warrantyMonths"), 12), notes: optStr(form.get("notes")) });
  revalidatePath("/catalog"); back("/catalog", "Đã thêm model.");
}
export async function createSupplierAction(form: FormData) {
  await requireSession(["owner", "sales"]);
  const db = getDb();
  await db.insert(suppliers).values({ name: str(form.get("name")), phone: optStr(form.get("phone")), address: optStr(form.get("address")) });
  revalidatePath("/stock"); back("/stock", "Đã thêm nhà cung cấp.");
}
export async function createProductAction(form: FormData) {
  const session = await requireSession(["owner", "sales"]);
  const db = getDb();
  try {
    const [p] = await db.insert(products).values({
      kind: str(form.get("kind")) as "machine" | "part" | "service",
      sku: str(form.get("sku")), name: str(form.get("name")),
      brandId: num(form.get("brandId")) || null, modelId: num(form.get("modelId")) || null,
      oemCode: optStr(form.get("oemCode")), substituteCode: optStr(form.get("substituteCode")),
      salePrice: num(form.get("salePrice")), minStock: num(form.get("minStock")),
    }).returning();
    await audit(db, session.uid, "create_product", "products", p.id, p.sku);
  } catch { fail("/catalog", "SKU đã tồn tại hoặc dữ liệu chưa hợp lệ."); }
  revalidatePath("/catalog"); back("/catalog", "Đã thêm sản phẩm.");
}
export async function addCompatibilityAction(form: FormData) {
  await requireSession(["owner", "sales"]);
  const db = getDb();
  await db.insert(compatibility).values({ partId: num(form.get("partId")), modelId: num(form.get("modelId")) }).onConflictDoNothing();
  revalidatePath("/catalog"); back("/catalog", "Đã gắn tương thích phụ tùng–model.");
}
export async function removeCompatibilityAction(form: FormData) {
  await requireSession(["owner", "sales"]);
  const db = getDb();
  await db.delete(compatibility).where(and(eq(compatibility.partId, num(form.get("partId"))), eq(compatibility.modelId, num(form.get("modelId")))));
  revalidatePath("/catalog"); back("/catalog", "Đã bỏ tương thích.");
}

// ---------- Stock in ----------
export async function stockInMachineAction(form: FormData) {
  const session = await requireSession(["owner", "sales"]);
  const db = getDb();
  const productId = num(form.get("productId"));
  const qty = Math.max(1, num(form.get("qty"), 1));
  const cost = num(form.get("cost"));
  const codes: string[] = [];
  await db.transaction(async (tx) => {
    for (let i = 0; i < qty; i++) {
      const code = await nextCode(tx, "unit", "MAY");
      codes.push(code);
      const [unit] = await tx.insert(units).values({
        code, productId, cost,
        serialNo: qty === 1 ? optStr(form.get("serialNo")) : null,
        barcode: qty === 1 ? optStr(form.get("barcode")) : null,
        supplierId: num(form.get("supplierId")) || null,
        accessories: optStr(form.get("accessories")), identifyingNotes: optStr(form.get("identifyingNotes")),
      }).returning();
      await tx.insert(stockMoves).values({ productId, unitId: unit.id, type: "in", qty: 1, unitCost: cost, refType: "stock_in", createdBy: session.uid });
    }
    await audit(tx, session.uid, "stock_in_machine", "products", productId, codes.join(","));
  });
  revalidatePath("/stock"); back("/stock", `Đã nhập ${qty} máy: ${codes.join(", ")}`);
}

export async function stockInPartAction(form: FormData) {
  const session = await requireSession(["owner", "sales"]);
  const db = getDb();
  const productId = num(form.get("productId"));
  const qty = num(form.get("qty"));
  const cost = num(form.get("cost"));
  if (qty <= 0) fail("/stock", "Số lượng nhập phải lớn hơn 0.");
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(products).where(eq(products.id, productId)).for("update");
    if (!p) throw new Error("Không thấy phụ tùng");
    const newQty = p.stockQty + qty;
    const newAvg = newQty > 0 ? Math.round((p.stockQty * p.avgCost + qty * cost) / newQty) : cost;
    await tx.update(products).set({ stockQty: newQty, avgCost: newAvg }).where(eq(products.id, productId));
    await tx.insert(stockMoves).values({ productId, type: "in", qty, unitCost: cost, refType: "stock_in", createdBy: session.uid });
    await audit(tx, session.uid, "stock_in_part", "products", productId, `${qty} x ${cost}`);
  });
  revalidatePath("/stock"); back("/stock", "Đã nhập phụ tùng, giá vốn bình quân đã cập nhật.");
}

export async function adjustStockAction(form: FormData) {
  const session = await requireSession(["owner"]);
  const db = getDb();
  const productId = num(form.get("productId"));
  const delta = num(form.get("delta"));
  if (!delta) fail("/stock", "Số điều chỉnh phải khác 0.");
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(products).where(eq(products.id, productId)).for("update");
    if (!p || p.stockQty + delta < 0) throw new Error("Tồn không đủ để điều chỉnh");
    await tx.update(products).set({ stockQty: p.stockQty + delta }).where(eq(products.id, productId));
    await tx.insert(stockMoves).values({ productId, type: "adjust", qty: delta, unitCost: p.avgCost, reason: optStr(form.get("reason")), createdBy: session.uid });
    await audit(tx, session.uid, "adjust_stock", "products", productId, `${delta}: ${str(form.get("reason"))}`);
  });
  revalidatePath("/stock"); back("/stock", "Đã ghi điều chỉnh kho (dòng mới trong sổ kho).");
}

export async function reverseMoveAction(form: FormData) {
  const session = await requireSession(["owner"]);
  const db = getDb();
  const moveId = num(form.get("moveId"));
  try {
    await db.transaction(async (tx) => {
      const [move] = await tx.select().from(stockMoves).where(eq(stockMoves.id, moveId));
      if (!move) throw new Error("Không thấy giao dịch kho");
      const [p] = await tx.select().from(products).where(eq(products.id, move.productId)).for("update");
      if (!move.unitId) {
        const newQty = (p?.stockQty ?? 0) - move.qty;
        if (newQty < 0) throw new Error("Đảo giao dịch sẽ làm tồn âm");
        await tx.update(products).set({ stockQty: newQty }).where(eq(products.id, move.productId));
      } else {
        // Máy: đảo nhập = đưa máy ra khỏi tồn; đảo xuất/bán = đưa về tồn
        await tx.update(units).set({ status: move.qty > 0 ? "returned" : "in_stock" }).where(eq(units.id, move.unitId));
      }
      await tx.insert(stockMoves).values({
        productId: move.productId, unitId: move.unitId, type: "reversal", qty: -move.qty,
        unitCost: move.unitCost, refType: "reversal", refId: move.id, reversalOfId: move.id,
        reason: optStr(form.get("reason")) ?? "Đảo giao dịch", createdBy: session.uid,
      });
      await audit(tx, session.uid, "reverse_move", "stock_moves", move.id, str(form.get("reason")));
    });
  } catch (e) { fail("/stock", e instanceof Error ? e.message : "Không đảo được giao dịch."); }
  revalidatePath("/stock"); back("/stock", "Đã ghi dòng đảo, dòng cũ giữ nguyên trong sổ kho.");
}

// ---------- Customers ----------
async function upsertCustomer(tx: any, name: string, phone: string, address?: string | null, zalo?: string | null) {
  const [existing] = await tx.select().from(customers).where(eq(customers.phone, phone));
  if (existing) {
    if (name && existing.name !== name) await tx.update(customers).set({ name }).where(eq(customers.id, existing.id));
    return existing;
  }
  const [created] = await tx.insert(customers).values({ name, phone, address: address ?? null, zalo: zalo ?? null }).returning();
  return created;
}
export async function createCustomerAction(form: FormData) {
  await requireSession(["owner", "sales"]);
  const db = getDb();
  if (!str(form.get("name")) || !str(form.get("phone"))) fail("/customers", "Cần tên và số điện thoại khách.");
  try {
    await db.insert(customers).values({ name: str(form.get("name")), phone: str(form.get("phone")), address: optStr(form.get("address")), zalo: optStr(form.get("zalo")), notes: optStr(form.get("notes")) });
  } catch { fail("/customers", "Số điện thoại đã có khách hàng."); }
  revalidatePath("/customers"); back("/customers", "Đã thêm khách hàng.");
}

// ---------- Sales ----------
export async function createSaleAction(form: FormData) {
  const session = await requireSession(["owner", "sales"]);
  const db = getDb();
  const unitIds = form.getAll("unitIds").map((v) => Number(v)).filter(Boolean);
  const partIds = form.getAll("partId").map((v) => Number(v));
  const partQtys = form.getAll("partQty").map((v) => Number(v));
  const customerName = str(form.get("customerName"));
  const customerPhone = str(form.get("customerPhone"));
  if (unitIds.length && (!customerName || !customerPhone)) fail("/sales", "Bán máy bắt buộc tên khách và số điện thoại để làm bảo hành.");
  if (!unitIds.length && !partIds.some((id, i) => id && partQtys[i] > 0)) fail("/sales", "Chưa chọn máy hoặc phụ tùng để bán.");
  const deliveryDate = str(form.get("deliveryDate")) || today();
  let saleId = 0;
  try {
    await db.transaction(async (tx) => {
      let customerId: number | null = null;
      if (customerPhone) customerId = (await upsertCustomer(tx, customerName || "Khách lẻ", customerPhone, optStr(form.get("customerAddress")), optStr(form.get("customerZalo")))).id;
      const code = await nextCode(tx, "sale", "HD");
      const [sale] = await tx.insert(sales).values({
        code, customerId, discount: num(form.get("discount")), paid: num(form.get("paid")),
        paymentMethod: str(form.get("paymentMethod")) || "cash", deliveryDate,
        notes: optStr(form.get("notes")), createdBy: session.uid,
      }).returning();
      saleId = sale.id;
      let subtotal = 0;
      for (const unitId of unitIds) {
        const [unit] = await tx.select().from(units).where(eq(units.id, unitId)).for("update");
        if (!unit || unit.status !== "in_stock") throw new Error(`Máy ${unit?.code ?? unitId} không còn trong kho, không bán trùng được.`);
        const [product] = await tx.select().from(products).where(eq(products.id, unit.productId));
        const price = num(form.get(`unitPrice_${unitId}`), product?.salePrice ?? 0);
        subtotal += price;
        await tx.update(units).set({ status: "sold" }).where(eq(units.id, unitId));
        await tx.insert(saleItems).values({ saleId: sale.id, productId: unit.productId, unitId, qty: 1, unitPrice: price, unitCost: unit.cost });
        await tx.insert(stockMoves).values({ productId: unit.productId, unitId, type: "sale", qty: -1, unitCost: unit.cost, refType: "sale", refId: sale.id, createdBy: session.uid });
        // Bảo hành
        let months = 12;
        if (product?.modelId) {
          const [model] = await tx.select().from(models).where(eq(models.id, product.modelId));
          if (model) months = model.warrantyMonths;
        }
        const warrantyCode = await nextCode(tx, "warranty", "BH");
        await tx.insert(warranties).values({
          code: warrantyCode, unitId, customerId: customerId!, saleId: sale.id,
          startDate: deliveryDate, endDate: addMonths(deliveryDate, months),
          terms: optStr(form.get("warrantyTerms")), accessories: optStr(form.get("accessories")) ?? unit.accessories,
          identifyingNotes: optStr(form.get("identifyingNotes")) ?? unit.identifyingNotes,
        });
      }
      for (let i = 0; i < partIds.length; i++) {
        const partId = partIds[i]; const qty = partQtys[i];
        if (!partId || !qty || qty <= 0) continue;
        const [p] = await tx.select().from(products).where(eq(products.id, partId)).for("update");
        if (!p) throw new Error("Không thấy phụ tùng");
        if (p.kind !== "service" && p.stockQty < qty) throw new Error(`Phụ tùng ${p.name} chỉ còn ${p.stockQty}.`);
        subtotal += p.salePrice * qty;
        if (p.kind !== "service") {
          await tx.update(products).set({ stockQty: p.stockQty - qty }).where(eq(products.id, partId));
          await tx.insert(stockMoves).values({ productId: partId, type: "sale", qty: -qty, unitCost: p.avgCost, refType: "sale", refId: sale.id, createdBy: session.uid });
        }
        await tx.insert(saleItems).values({ saleId: sale.id, productId: partId, qty, unitPrice: p.salePrice, unitCost: p.avgCost });
      }
      const total = Math.max(0, subtotal - num(form.get("discount")));
      await tx.update(sales).set({ subtotal, total, paid: num(form.get("paid")) || total }).where(eq(sales.id, sale.id));
      await audit(tx, session.uid, "create_sale", "sales", sale.id, `${code} tổng ${total}`);
    });
  } catch (e) { fail("/sales", e instanceof Error ? e.message : "Không tạo được đơn bán."); }
  revalidatePath("/sales"); revalidatePath("/stock"); revalidatePath("/");
  redirect(`/sales/${saleId}?msg=${encodeURIComponent("Đã bán hàng, kiểm tra phiếu bảo hành bên dưới.")}`);
}

// ---------- Repairs ----------
export async function createRepairAction(form: FormData) {
  const session = await requireSession();
  const db = getDb();
  if (!str(form.get("customerName")) || !str(form.get("customerPhone"))) fail("/repairs", "Cần tên và số điện thoại khách.");
  let repairId = 0;
  await db.transaction(async (tx) => {
    const customer = await upsertCustomer(tx, str(form.get("customerName")), str(form.get("customerPhone")), optStr(form.get("customerAddress")));
    const warrantyCode = str(form.get("warrantyCode"));
    let unitId: number | null = num(form.get("unitId")) || null;
    let warrantyId: number | null = null;
    let isWarranty = form.get("isWarranty") === "on";
    if (warrantyCode) {
      const [w] = await tx.select().from(warranties).where(eq(warranties.code, warrantyCode));
      if (w) { warrantyId = w.id; unitId = w.unitId; if (w.endDate >= today()) isWarranty = true; }
    }
    const code = await nextCode(tx, "repair", "SC");
    const [repair] = await tx.insert(repairs).values({
      code, customerId: customer.id, unitId, warrantyId,
      externalMachine: unitId ? null : optStr(form.get("externalMachine")),
      issue: str(form.get("issue")), condition: optStr(form.get("condition")), accessories: optStr(form.get("accessories")),
      isWarranty, quoteAmount: num(form.get("quoteAmount")), laborCharge: num(form.get("laborCharge")),
      deposit: num(form.get("deposit")), dueDate: optStr(form.get("dueDate")),
      technicianName: optStr(form.get("technicianName")), notes: optStr(form.get("notes")), createdBy: session.uid,
    }).returning();
    repairId = repair.id;
    if (unitId) await tx.update(units).set({ status: "in_repair" }).where(eq(units.id, unitId));
    await audit(tx, session.uid, "create_repair", "repairs", repair.id, code);
  });
  revalidatePath("/repairs"); redirect(`/repairs/${repairId}?msg=${encodeURIComponent("Đã tiếp nhận máy sửa.")}`);
}

export async function updateRepairAction(form: FormData) {
  const session = await requireSession();
  const db = getDb();
  const id = num(form.get("id"));
  const status = str(form.get("status")) as typeof repairs.$inferSelect.status;
  await db.transaction(async (tx) => {
    const [repair] = await tx.select().from(repairs).where(eq(repairs.id, id));
    if (!repair) throw new Error("Không thấy phiếu sửa");
    await tx.update(repairs).set({
      status, quoteAmount: num(form.get("quoteAmount"), repair.quoteAmount),
      quoteApproved: form.get("quoteApproved") === "on",
      laborCharge: repair.isWarranty ? 0 : num(form.get("laborCharge"), repair.laborCharge),
      deposit: num(form.get("deposit"), repair.deposit), paid: num(form.get("paid"), repair.paid),
      dueDate: optStr(form.get("dueDate")) ?? repair.dueDate,
      technicianName: optStr(form.get("technicianName")) ?? repair.technicianName,
      notes: optStr(form.get("notes")) ?? repair.notes, updatedAt: new Date(),
    }).where(eq(repairs.id, id));
    if (status === "returned" && repair.unitId) {
      const [w] = await tx.select().from(warranties).where(eq(warranties.unitId, repair.unitId));
      await tx.update(units).set({ status: w ? "sold" : "in_stock" }).where(eq(units.id, repair.unitId));
    }
    await audit(tx, session.uid, "update_repair", "repairs", id, status);
  });
  revalidatePath(`/repairs/${id}`); back(`/repairs/${id}`, "Đã cập nhật phiếu sửa.");
}

export async function addRepairPartAction(form: FormData) {
  await requireSession();
  const db = getDb();
  const repairId = num(form.get("repairId"));
  const productId = num(form.get("productId"));
  const qty = Math.max(1, num(form.get("qty"), 1));
  const [repair] = await db.select().from(repairs).where(eq(repairs.id, repairId));
  const [p] = await db.select().from(products).where(eq(products.id, productId));
  if (!repair || !p) fail(`/repairs/${repairId}`, "Không thấy phiếu sửa hoặc phụ tùng.");
  await db.insert(repairItems).values({
    repairId, productId, qty,
    unitPrice: repair!.isWarranty ? 0 : p!.salePrice, // bảo hành: khách không trả tiền phụ tùng
    unitCost: p!.avgCost, confirmed: false,
  });
  revalidatePath(`/repairs/${repairId}`); back(`/repairs/${repairId}`, "Đã thêm phụ tùng dự kiến (chưa trừ kho). Bấm Xác nhận dùng khi đã lắp thật.");
}

export async function confirmRepairPartAction(form: FormData) {
  const session = await requireSession();
  const db = getDb();
  const itemId = num(form.get("itemId"));
  let repairId = 0;
  try {
    await db.transaction(async (tx) => {
      const [item] = await tx.select().from(repairItems).where(eq(repairItems.id, itemId)).for("update");
      if (!item || item.confirmed) throw new Error("Dòng phụ tùng đã xác nhận hoặc không tồn tại");
      repairId = item.repairId;
      const [p] = await tx.select().from(products).where(eq(products.id, item.productId)).for("update");
      if (!p || p.stockQty < item.qty) throw new Error(`Phụ tùng ${p?.name ?? ""} không đủ tồn.`);
      await tx.update(products).set({ stockQty: p.stockQty - item.qty }).where(eq(products.id, p.id));
      const [move] = await tx.insert(stockMoves).values({
        productId: p.id, type: "repair_use", qty: -item.qty, unitCost: p.avgCost,
        refType: "repair", refId: item.repairId, createdBy: session.uid,
      }).returning();
      await tx.update(repairItems).set({ confirmed: true, confirmedAt: new Date(), unitCost: p.avgCost, stockMoveId: move.id }).where(eq(repairItems.id, itemId));
      await audit(tx, session.uid, "confirm_repair_part", "repairs", item.repairId, `${p.name} x${item.qty}`);
    });
  } catch (e) { fail(`/repairs/${repairId || ""}`, e instanceof Error ? e.message : "Không xác nhận được phụ tùng."); }
  revalidatePath(`/repairs/${repairId}`); back(`/repairs/${repairId}`, "Đã trừ kho phụ tùng cho phiếu sửa.");
}

export async function removeRepairPartAction(form: FormData) {
  await requireSession();
  const db = getDb();
  const itemId = num(form.get("itemId"));
  const [item] = await db.select().from(repairItems).where(eq(repairItems.id, itemId));
  if (item && !item.confirmed) await db.delete(repairItems).where(eq(repairItems.id, itemId));
  revalidatePath(`/repairs/${item?.repairId ?? ""}`); back(`/repairs/${item?.repairId ?? ""}`, "Đã bỏ dòng phụ tùng chưa xác nhận.");
}

// ---------- CSV import ----------
export async function importCsvAction(form: FormData) {
  const session = await requireSession(["owner", "sales"]);
  const db = getDb();
  const kind = str(form.get("kind"));
  const file = form.get("file") as File | null;
  const text = file && file.size ? await file.text() : str(form.get("csv"));
  if (!text) fail("/data", "Chưa có nội dung CSV.");
  const rows = parseCsv(text);
  let ok = 0;
  for (const row of rows) {
    try {
      if (kind === "customers") {
        if (!row.name || !row.phone) continue;
        await db.insert(customers).values({ name: row.name, phone: row.phone, address: row.address || null, zalo: row.zalo || null }).onConflictDoNothing();
      } else {
        if (!row.sku || !row.name) continue;
        await db.insert(products).values({
          kind: (["machine", "part", "service"].includes(row.kind) ? row.kind : "part") as "machine" | "part" | "service",
          sku: row.sku, name: row.name, oemCode: row.oem_code || null, substituteCode: row.substitute_code || null,
          salePrice: Number(row.sale_price) || 0, minStock: Number(row.min_stock) || 0,
        }).onConflictDoNothing();
      }
      ok++;
    } catch { /* bỏ dòng lỗi */ }
  }
  await audit(db, session.uid, "import_csv", kind, null, `${ok}/${rows.length} dòng`);
  revalidatePath("/data"); back("/data", `Đã nhập ${ok}/${rows.length} dòng (dòng trùng bị bỏ qua).`);
}
