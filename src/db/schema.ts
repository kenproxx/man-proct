import { bigint, boolean, date, integer, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["owner", "sales", "technician"]);
export const productKindEnum = pgEnum("product_kind", ["machine", "part", "service"]);
export const unitStatusEnum = pgEnum("unit_status", ["in_stock", "sold", "in_repair", "returned"]);
export const moveTypeEnum = pgEnum("move_type", ["in", "out", "sale", "repair_use", "adjust", "reversal"]);
export const repairStatusEnum = pgEnum("repair_status", ["received", "checking", "waiting_quote", "waiting_parts", "repairing", "done", "returned", "cancelled"]);

const money = (name: string) => bigint(name, { mode: "number" });
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("sales"),
  active: boolean("active").notNull().default(true),
  createdAt: created(),
});

export const brands = pgTable("brands", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: created(),
});

export const models = pgTable("models", {
  id: serial("id").primaryKey(),
  brandId: integer("brand_id").references(() => brands.id),
  name: text("name").notNull(),
  warrantyMonths: integer("warranty_months").notNull().default(12),
  notes: text("notes"),
  createdAt: created(),
});

export const suppliers = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone"),
  address: text("address"),
  notes: text("notes"),
  createdAt: created(),
});

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  address: text("address"),
  zalo: text("zalo"),
  notes: text("notes"),
  createdAt: created(),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  kind: productKindEnum("kind").notNull(),
  sku: text("sku").notNull().unique(),
  name: text("name").notNull(),
  brandId: integer("brand_id").references(() => brands.id),
  modelId: integer("model_id").references(() => models.id),
  oemCode: text("oem_code"),
  substituteCode: text("substitute_code"),
  salePrice: money("sale_price").notNull().default(0),
  minStock: integer("min_stock").notNull().default(0),
  stockQty: integer("stock_qty").notNull().default(0), // phụ tùng; máy quản lý theo units
  avgCost: money("avg_cost").notNull().default(0), // giá vốn bình quân di động (phụ tùng)
  active: boolean("active").notNull().default(true),
  createdAt: created(),
});

export const compatibility = pgTable("compatibility", {
  partId: integer("part_id").notNull().references(() => products.id),
  modelId: integer("model_id").notNull().references(() => models.id),
}, (t) => [primaryKey({ columns: [t.partId, t.modelId] })]);

export const units = pgTable("units", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(), // mã nội bộ MAY-000001
  productId: integer("product_id").notNull().references(() => products.id),
  serialNo: text("serial_no"), // seri hãng, tùy chọn
  barcode: text("barcode"), // tùy chọn
  cost: money("cost").notNull().default(0),
  status: unitStatusEnum("status").notNull().default("in_stock"),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  accessories: text("accessories"),
  identifyingNotes: text("identifying_notes"),
  notes: text("notes"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: created(),
});

export const stockMoves = pgTable("stock_moves", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id),
  unitId: integer("unit_id").references(() => units.id),
  type: moveTypeEnum("type").notNull(),
  qty: integer("qty").notNull(), // có dấu: nhập +, xuất -
  unitCost: money("unit_cost").notNull().default(0),
  refType: text("ref_type"),
  refId: integer("ref_id"),
  reason: text("reason"),
  reversalOfId: integer("reversal_of_id"),
  createdBy: integer("created_by").references(() => users.id),
  createdAt: created(),
});

export const sales = pgTable("sales", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  customerId: integer("customer_id").references(() => customers.id),
  subtotal: money("subtotal").notNull().default(0),
  discount: money("discount").notNull().default(0),
  total: money("total").notNull().default(0),
  paid: money("paid").notNull().default(0),
  paymentMethod: text("payment_method").notNull().default("cash"),
  deliveryDate: date("delivery_date").notNull().defaultNow(),
  notes: text("notes"),
  createdBy: integer("created_by").references(() => users.id),
  createdAt: created(),
});

export const saleItems = pgTable("sale_items", {
  id: serial("id").primaryKey(),
  saleId: integer("sale_id").notNull().references(() => sales.id),
  productId: integer("product_id").notNull().references(() => products.id),
  unitId: integer("unit_id").references(() => units.id),
  qty: integer("qty").notNull().default(1),
  unitPrice: money("unit_price").notNull().default(0),
  unitCost: money("unit_cost").notNull().default(0),
});

export const warranties = pgTable("warranties", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(), // mã bảo hành BH-000001
  unitId: integer("unit_id").notNull().references(() => units.id),
  customerId: integer("customer_id").notNull().references(() => customers.id),
  saleId: integer("sale_id").references(() => sales.id),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  terms: text("terms"),
  accessories: text("accessories"),
  identifyingNotes: text("identifying_notes"),
  createdAt: created(),
}, (t) => [uniqueIndex("warranties_unit_unique").on(t.unitId)]);

export const repairs = pgTable("repairs", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  customerId: integer("customer_id").notNull().references(() => customers.id),
  unitId: integer("unit_id").references(() => units.id),
  warrantyId: integer("warranty_id").references(() => warranties.id),
  externalMachine: text("external_machine"), // máy ngoài shop: mô tả model/đặc điểm
  issue: text("issue").notNull(),
  condition: text("condition"),
  accessories: text("accessories"),
  status: repairStatusEnum("status").notNull().default("received"),
  isWarranty: boolean("is_warranty").notNull().default(false),
  quoteAmount: money("quote_amount").notNull().default(0),
  quoteApproved: boolean("quote_approved").notNull().default(false),
  laborCharge: money("labor_charge").notNull().default(0),
  deposit: money("deposit").notNull().default(0),
  paid: money("paid").notNull().default(0),
  dueDate: date("due_date"),
  technicianId: integer("technician_id").references(() => users.id),
  technicianName: text("technician_name"),
  notes: text("notes"),
  createdBy: integer("created_by").references(() => users.id),
  createdAt: created(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const repairItems = pgTable("repair_items", {
  id: serial("id").primaryKey(),
  repairId: integer("repair_id").notNull().references(() => repairs.id),
  productId: integer("product_id").notNull().references(() => products.id),
  qty: integer("qty").notNull().default(1),
  unitPrice: money("unit_price").notNull().default(0), // giá tính khách (0 nếu bảo hành)
  unitCost: money("unit_cost").notNull().default(0),
  confirmed: boolean("confirmed").notNull().default(false),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  stockMoveId: integer("stock_move_id"),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: integer("entity_id"),
  detail: text("detail"),
  createdAt: created(),
});

export const counters = pgTable("counters", {
  name: text("name").primaryKey(),
  value: integer("value").notNull().default(0),
});
