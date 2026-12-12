import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  int,
  bigint,
  decimal,
  boolean,
  timestamp,
  index,
} from "drizzle-orm/mysql-core";

const money = (name: string) =>
  decimal(name, { precision: 12, scale: 2, mode: "number" }).notNull().default(0);

// ---------- الإعدادات ----------
export const settings = mysqlTable("settings", {
  id: serial("id").primaryKey(),
  shopName: varchar("shop_name", { length: 255 }).notNull().default("ابن عمر لخدمات السيارات"),
  shopNameEn: varchar("shop_name_en", { length: 255 }).notNull().default("Ibn Omar Auto Services"),
  phone: varchar("phone", { length: 50 }).notNull().default(""),
  address: varchar("address", { length: 500 }).notNull().default(""),
  currency: varchar("currency", { length: 20 }).notNull().default("ريال"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

// ---------- المستخدمون ----------
export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  username: varchar("username", { length: 50 }).notNull().unique(),
  pin: varchar("pin", { length: 20 }).notNull(),
  role: mysqlEnum("role", ["admin", "cashier"]).notNull().default("cashier"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- المخزون ----------
export const products = mysqlTable(
  "products",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    category: varchar("category", { length: 100 }).notNull(),
    manufacturer: varchar("manufacturer", { length: 255 }).notNull().default(""),
    model: varchar("model", { length: 255 }).notNull().default(""),
    purchasePrice: money("purchase_price"),
    salePrice: money("sale_price"),
    quantity: int("quantity").notNull().default(0),
    minQuantity: int("min_quantity").notNull().default(3),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [index("idx_products_name").on(t.name), index("idx_products_category").on(t.category)],
);

// ---------- الخدمات ----------
export const services = mysqlTable("services", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description").notNull(),
  price: money("price"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- العملاء ----------
export const customers = mysqlTable("customers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }).notNull().default(""),
  notes: varchar("notes", { length: 500 }).notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- المبيعات ----------
export const sales = mysqlTable("sales", {
  id: serial("id").primaryKey(),
  customerName: varchar("customer_name", { length: 255 }).notNull().default(""),
  customerPhone: varchar("customer_phone", { length: 50 }).notNull().default(""),
  customerId: bigint("customer_id", { mode: "number", unsigned: true }).references(
    () => customers.id,
    { onDelete: "set null" },
  ),
  total: money("total"),
  costTotal: money("cost_total"),
  profit: money("profit"),
  paymentType: mysqlEnum("payment_type", ["cash", "debt"]).notNull().default("cash"),
  userName: varchar("user_name", { length: 100 }).notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const saleItems = mysqlTable("sale_items", {
  id: serial("id").primaryKey(),
  saleId: bigint("sale_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => sales.id, { onDelete: "cascade" }),
  productId: bigint("product_id", { mode: "number", unsigned: true }).references(
    () => products.id,
    { onDelete: "set null" },
  ),
  serviceId: bigint("service_id", { mode: "number", unsigned: true }).references(
    () => services.id,
    { onDelete: "set null" },
  ),
  itemName: varchar("item_name", { length: 255 }).notNull(),
  unitPrice: money("unit_price"),
  costPrice: money("cost_price"),
  quantity: int("quantity").notNull(),
  total: money("total"),
});

// ---------- ديون العملاء ----------
export const debts = mysqlTable("debts", {
  id: serial("id").primaryKey(),
  customerId: bigint("customer_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  saleId: bigint("sale_id", { mode: "number", unsigned: true }).references(() => sales.id, {
    onDelete: "set null",
  }),
  description: varchar("description", { length: 500 }).notNull().default(""),
  totalAmount: money("total_amount"),
  paidAmount: money("paid_amount"),
  dueDate: timestamp("due_date"),
  status: mysqlEnum("status", ["open", "paid"]).notNull().default("open"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const debtPayments = mysqlTable("debt_payments", {
  id: serial("id").primaryKey(),
  debtId: bigint("debt_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => debts.id, { onDelete: "cascade" }),
  customerId: bigint("customer_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  amount: money("amount"),
  note: varchar("note", { length: 500 }).notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- الموردون والمشتريات ----------
export const suppliers = mysqlTable("suppliers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }).notNull().default(""),
  company: varchar("company", { length: 255 }).notNull().default(""),
  notes: varchar("notes", { length: 500 }).notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const purchases = mysqlTable("purchases", {
  id: serial("id").primaryKey(),
  supplierId: bigint("supplier_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => suppliers.id, { onDelete: "restrict" }),
  total: money("total"),
  paidAmount: money("paid_amount"),
  paymentType: mysqlEnum("payment_type", ["cash", "debt"]).notNull().default("cash"),
  userName: varchar("user_name", { length: 100 }).notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const purchaseItems = mysqlTable("purchase_items", {
  id: serial("id").primaryKey(),
  purchaseId: bigint("purchase_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => purchases.id, { onDelete: "cascade" }),
  productId: bigint("product_id", { mode: "number", unsigned: true }).references(
    () => products.id,
    { onDelete: "set null" },
  ),
  itemName: varchar("item_name", { length: 255 }).notNull(),
  quantity: int("quantity").notNull(),
  unitPrice: money("unit_price"),
  total: money("total"),
});

// ---------- المصروفات ----------
export const expenses = mysqlTable("expenses", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  category: varchar("category", { length: 100 }).notNull().default("عام"),
  amount: money("amount"),
  note: varchar("note", { length: 500 }).notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- سجل العمليات ----------
export const auditLog = mysqlTable("audit_log", {
  id: serial("id").primaryKey(),
  userName: varchar("user_name", { length: 100 }).notNull().default(""),
  action: varchar("action", { length: 100 }).notNull(),
  entity: varchar("entity", { length: 100 }).notNull().default(""),
  entityId: bigint("entity_id", { mode: "number", unsigned: true }),
  details: text("details"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
