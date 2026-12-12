import { z } from "zod";
import { eq, desc, and, gte, lte } from "drizzle-orm";
import { createRouter, publicQuery } from "../middleware";
import { getDb } from "../queries/connection";
import {
  suppliers,
  purchases,
  purchaseItems,
  products,
  expenses,
  sales,
  saleItems,
  debts,
  debtPayments,
  auditLog,
  settings,
  users,
  customers,
  services,
} from "@db/schema";
import { audit, r2, startOfDay, startOfMonth } from "./helpers";

const moneyVal = z.number().min(0).max(99999999);

// ---------------- الموردون ----------------
export const suppliersRouter = createRouter({
  list: publicQuery
    .input(z.object({ search: z.string().default("") }))
    .query(async ({ input }) => {
      const db = getDb();
      let rows = await db.select().from(suppliers).orderBy(desc(suppliers.createdAt));
      if (input.search) {
        const s = input.search.toLowerCase();
        rows = rows.filter(
          (r) => r.name.toLowerCase().includes(s) || r.phone.includes(s) || r.company.toLowerCase().includes(s),
        );
      }
      const allPurchases = await db.select().from(purchases);
      const dueBySupplier = new Map<number, number>();
      for (const p of allPurchases) {
        const due = p.total - p.paidAmount;
        if (due > 0) dueBySupplier.set(p.supplierId, (dueBySupplier.get(p.supplierId) ?? 0) + due);
      }
      return rows.map((r) => ({ ...r, due: r2(dueBySupplier.get(r.id) ?? 0) }));
    }),

  create: publicQuery
    .input(
      z.object({
        name: z.string().min(1).max(255),
        phone: z.string().max(50).default(""),
        company: z.string().max(255).default(""),
        notes: z.string().max(500).default(""),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [res] = await db.insert(suppliers).values(input);
      await audit("", "إضافة مورد", "suppliers", Number(res.insertId), input.name);
      return { id: Number(res.insertId) };
    }),

  update: publicQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(255),
        phone: z.string().max(50).default(""),
        company: z.string().max(255).default(""),
        notes: z.string().max(500).default(""),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...rest } = input;
      await db.update(suppliers).set(rest).where(eq(suppliers.id, id));
      await audit("", "تعديل مورد", "suppliers", id, input.name);
      return { ok: true };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const linked = await db.select().from(purchases).where(eq(purchases.supplierId, input.id));
      if (linked.length) throw new Error("لا يمكن حذف مورد لديه فواتير مشتريات — عدّل بياناته بدلاً من ذلك");
      await db.delete(suppliers).where(eq(suppliers.id, input.id));
      await audit("", "حذف مورد", "suppliers", input.id, "");
      return { ok: true };
    }),

  statement: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = getDb();
      const [supplier] = await db.select().from(suppliers).where(eq(suppliers.id, input.id));
      if (!supplier) throw new Error("المورد غير موجود");
      const supPurchases = await db
        .select()
        .from(purchases)
        .where(eq(purchases.supplierId, input.id))
        .orderBy(desc(purchases.createdAt));
      let items: typeof purchaseItems.$inferSelect[] = [];
      if (supPurchases.length) {
        const { inArray } = await import("drizzle-orm");
        items = await db
          .select()
          .from(purchaseItems)
          .where(inArray(purchaseItems.purchaseId, supPurchases.map((p) => p.id)));
      }
      const total = supPurchases.reduce((a, p) => a + p.total, 0);
      const paid = supPurchases.reduce((a, p) => a + p.paidAmount, 0);
      return {
        supplier,
        purchases: supPurchases.map((p) => ({ ...p, items: items.filter((i) => i.purchaseId === p.id) })),
        total: r2(total),
        paid: r2(paid),
        remaining: r2(Math.max(0, total - paid)),
      };
    }),
});

// ---------------- المشتريات ----------------
const purchaseItemInput = z.object({
  productId: z.number().int().positive().optional(),
  itemName: z.string().min(1).max(255),
  quantity: z.number().int().min(1).max(999999),
  unitPrice: moneyVal,
});

async function applyPurchaseStock(
  items: Array<{ productId?: number; quantity: number; unitPrice: number }>,
  sign: 1 | -1,
  updatePrices: boolean,
) {
  const db = getDb();
  for (const item of items) {
    if (!item.productId) continue;
    const [p] = await db.select().from(products).where(eq(products.id, item.productId));
    if (!p) continue;
    const newQty = Math.max(0, p.quantity + sign * item.quantity);
    await db
      .update(products)
      .set({
        quantity: newQty,
        ...(updatePrices && sign === 1 ? { purchasePrice: r2(item.unitPrice) } : {}),
      })
      .where(eq(products.id, p.id));
  }
}

export const purchasesRouter = createRouter({
  list: publicQuery
    .input(
      z.object({
        supplierId: z.number().int().positive().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conds = [];
      if (input.supplierId) conds.push(eq(purchases.supplierId, input.supplierId));
      if (input.from) conds.push(gte(purchases.createdAt, new Date(input.from)));
      if (input.to) {
        const to = new Date(input.to);
        to.setHours(23, 59, 59, 999);
        conds.push(lte(purchases.createdAt, to));
      }
      const rows = await db
        .select({ purchase: purchases, supplierName: suppliers.name })
        .from(purchases)
        .leftJoin(suppliers, eq(purchases.supplierId, suppliers.id))
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(purchases.createdAt));
      if (!rows.length) return [];
      const { inArray } = await import("drizzle-orm");
      const items = await db
        .select()
        .from(purchaseItems)
        .where(inArray(purchaseItems.purchaseId, rows.map((r) => r.purchase.id)));
      return rows.map((r) => ({
        ...r.purchase,
        supplierName: r.supplierName ?? "",
        remaining: r2(Math.max(0, r.purchase.total - r.purchase.paidAmount)),
        items: items.filter((i) => i.purchaseId === r.purchase.id),
      }));
    }),

  create: publicQuery
    .input(
      z.object({
        supplierId: z.number().int().positive(),
        paymentType: z.enum(["cash", "debt"]),
        paidAmount: moneyVal.default(0),
        updatePrices: z.boolean().default(false),
        userName: z.string().max(100).default(""),
        items: z.array(purchaseItemInput).min(1),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [sup] = await db.select().from(suppliers).where(eq(suppliers.id, input.supplierId));
      if (!sup) throw new Error("المورد غير موجود");
      const total = r2(input.items.reduce((a, i) => a + i.unitPrice * i.quantity, 0));
      const paid = input.paymentType === "cash" ? total : r2(Math.min(input.paidAmount, total));

      const [res] = await db.insert(purchases).values({
        supplierId: input.supplierId,
        total,
        paidAmount: paid,
        paymentType: input.paymentType,
        userName: input.userName,
      });
      const purchaseId = Number(res.insertId);
      await db.insert(purchaseItems).values(
        input.items.map((i) => ({
          purchaseId,
          productId: i.productId ?? null,
          itemName: i.itemName,
          quantity: i.quantity,
          unitPrice: r2(i.unitPrice),
          total: r2(i.unitPrice * i.quantity),
        })),
      );
      await applyPurchaseStock(input.items, 1, input.updatePrices);
      await audit(input.userName, "إنشاء فاتورة شراء", "purchases", purchaseId, `إجمالي ${total}`);
      return { id: purchaseId, total };
    }),

  pay: publicQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        amount: moneyVal,
        userName: z.string().default(""),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [p] = await db.select().from(purchases).where(eq(purchases.id, input.id));
      if (!p) throw new Error("الفاتورة غير موجودة");
      const remaining = r2(p.total - p.paidAmount);
      if (input.amount > remaining + 0.001) throw new Error("المبلغ أكبر من المتبقي");
      await db
        .update(purchases)
        .set({ paidAmount: r2(p.paidAmount + input.amount) })
        .where(eq(purchases.id, p.id));
      await audit(input.userName, "سداد للمورد", "purchases", p.id, `${input.amount}`);
      return { ok: true };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive(), userName: z.string().default("") }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [p] = await db.select().from(purchases).where(eq(purchases.id, input.id));
      if (!p) throw new Error("الفاتورة غير موجودة");
      const items = await db.select().from(purchaseItems).where(eq(purchaseItems.purchaseId, p.id));
      // عكس أثر المخزون
      await applyPurchaseStock(
        items.map((i) => ({ productId: i.productId ?? undefined, quantity: i.quantity, unitPrice: i.unitPrice })),
        -1,
        false,
      );
      await db.delete(purchases).where(eq(purchases.id, p.id));
      await audit(input.userName, "حذف فاتورة شراء", "purchases", p.id, `إجمالي ${p.total}`);
      return { ok: true };
    }),
});

// ---------------- المصروفات ----------------
export const expensesRouter = createRouter({
  list: publicQuery
    .input(
      z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        limit: z.number().int().default(500),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conds = [];
      if (input.from) conds.push(gte(expenses.createdAt, new Date(input.from)));
      if (input.to) {
        const to = new Date(input.to);
        to.setHours(23, 59, 59, 999);
        conds.push(lte(expenses.createdAt, to));
      }
      return db
        .select()
        .from(expenses)
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(expenses.createdAt))
        .limit(input.limit);
    }),

  create: publicQuery
    .input(
      z.object({
        title: z.string().min(1).max(255),
        category: z.string().max(100).default("عام"),
        amount: moneyVal,
        note: z.string().max(500).default(""),
        userName: z.string().default(""),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const { userName, ...rest } = input;
      const [res] = await db.insert(expenses).values({ ...rest, amount: r2(input.amount) });
      await audit(userName, "إضافة مصروف", "expenses", Number(res.insertId), `${input.title} - ${input.amount}`);
      return { id: Number(res.insertId) };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive(), userName: z.string().default("") }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.delete(expenses).where(eq(expenses.id, input.id));
      await audit(input.userName, "حذف مصروف", "expenses", input.id, "");
      return { ok: true };
    }),
});

// ---------------- لوحة التحكم والحسابات ----------------
export const dashboardRouter = createRouter({
  stats: publicQuery.query(async () => {
    const db = getDb();
    const [allProducts, allSales, allSaleItems, allDebts, allPayments, allPurchases, allExpenses] =
      await Promise.all([
        db.select().from(products),
        db.select().from(sales),
        db.select().from(saleItems),
        db.select().from(debts),
        db.select().from(debtPayments),
        db.select().from(purchases),
        db.select().from(expenses),
      ]);

    const inventoryValue = r2(allProducts.reduce((a, p) => a + p.purchasePrice * p.quantity, 0));
    const inventorySaleValue = r2(allProducts.reduce((a, p) => a + p.salePrice * p.quantity, 0));
    const lowStock = allProducts
      .filter((p) => p.quantity <= p.minQuantity)
      .sort((a, b) => a.quantity - b.quantity)
      .slice(0, 12);

    const dayStart = startOfDay();
    const monthStart = startOfMonth();
    const todaySales = allSales.filter((s) => new Date(s.createdAt) >= dayStart);
    const monthSalesList = allSales.filter((s) => new Date(s.createdAt) >= monthStart);
    const todayTotal = r2(todaySales.reduce((a, s) => a + s.total, 0));
    const todayProfit = r2(todaySales.reduce((a, s) => a + s.profit, 0));
    const monthTotal = r2(monthSalesList.reduce((a, s) => a + s.total, 0));
    const monthProfit = r2(monthSalesList.reduce((a, s) => a + s.profit, 0));

    // الأكثر مبيعاً
    const qtyByProduct = new Map<number, number>();
    for (const i of allSaleItems) {
      if (i.productId) qtyByProduct.set(i.productId, (qtyByProduct.get(i.productId) ?? 0) + i.quantity);
    }
    const topProducts = [...qtyByProduct.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, qty]) => {
        const p = allProducts.find((x) => x.id === id);
        return { id, name: p?.name ?? "قطعة محذوفة", quantity: qty, category: p?.category ?? "" };
      });

    // مبيعات آخر 7 أيام للرسم البياني
    const chart: Array<{ day: string; total: number; profit: number }> = [];
    for (let d = 6; d >= 0; d--) {
      const day = new Date();
      day.setDate(day.getDate() - d);
      const s = startOfDay(day);
      const e = new Date(s);
      e.setDate(e.getDate() + 1);
      const daySales = allSales.filter((x) => {
        const t = new Date(x.createdAt);
        return t >= s && t < e;
      });
      chart.push({
        day: s.toLocaleDateString("ar", { weekday: "short" }),
        total: r2(daySales.reduce((a, x) => a + x.total, 0)),
        profit: r2(daySales.reduce((a, x) => a + x.profit, 0)),
      });
    }

    const recentSales = [...allSales]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);

    const customerDebtsTotal = r2(
      allDebts.reduce((a, d) => a + Math.max(0, d.totalAmount - d.paidAmount), 0),
    );
    const supplierDuesTotal = r2(allPurchases.reduce((a, p) => a + Math.max(0, p.total - p.paidAmount), 0));
    const cashBox = r2(
      allSales.filter((s) => s.paymentType === "cash").reduce((a, s) => a + s.total, 0) +
        allPayments.reduce((a, p) => a + p.amount, 0) -
        allPurchases.reduce((a, p) => a + p.paidAmount, 0) -
        allExpenses.reduce((a, e) => a + e.amount, 0),
    );

    return {
      inventoryValue,
      inventorySaleValue,
      productCount: allProducts.length,
      lowStockCount: allProducts.filter((p) => p.quantity <= p.minQuantity).length,
      lowStock,
      todayTotal,
      todayProfit,
      monthTotal,
      monthProfit,
      totalSales: r2(allSales.reduce((a, s) => a + s.total, 0)),
      totalProfit: r2(allSales.reduce((a, s) => a + s.profit, 0)),
      topProducts,
      chart,
      recentSales,
      customerDebtsTotal,
      supplierDuesTotal,
      cashBox,
      salesCount: allSales.length,
    };
  }),

  financeSummary: publicQuery.query(async () => {
    const db = getDb();
    const [allSales, allPurchases, allExpenses, allDebts, allPayments] = await Promise.all([
      db.select().from(sales),
      db.select().from(purchases),
      db.select().from(expenses),
      db.select().from(debts),
      db.select().from(debtPayments),
    ]);
    const monthStart = startOfMonth();
    const dayStart = startOfDay();
    const inMonth = (d: Date) => new Date(d) >= monthStart;
    const inDay = (d: Date) => new Date(d) >= dayStart;

    const totalSales = r2(allSales.reduce((a, s) => a + s.total, 0));
    const totalPurchases = r2(allPurchases.reduce((a, p) => a + p.total, 0));
    const totalExpenses = r2(allExpenses.reduce((a, e) => a + e.amount, 0));
    const totalProfit = r2(allSales.reduce((a, s) => a + s.profit, 0));
    const netProfit = r2(totalProfit - totalExpenses);

    const monthSales = r2(allSales.filter((s) => inMonth(s.createdAt)).reduce((a, s) => a + s.total, 0));
    const monthPurchases = r2(allPurchases.filter((p) => inMonth(p.createdAt)).reduce((a, p) => a + p.total, 0));
    const monthExpenses = r2(allExpenses.filter((e) => inMonth(e.createdAt)).reduce((a, e) => a + e.amount, 0));
    const monthProfit = r2(allSales.filter((s) => inMonth(s.createdAt)).reduce((a, s) => a + s.profit, 0));

    const todayExpenses = r2(allExpenses.filter((e) => inDay(e.createdAt)).reduce((a, e) => a + e.amount, 0));
    const todaySalesTotal = r2(allSales.filter((s) => inDay(s.createdAt)).reduce((a, s) => a + s.total, 0));

    const customerDebts = r2(allDebts.reduce((a, d) => a + Math.max(0, d.totalAmount - d.paidAmount), 0));
    const supplierDues = r2(allPurchases.reduce((a, p) => a + Math.max(0, p.total - p.paidAmount), 0));
    const cashBox = r2(
      allSales.filter((s) => s.paymentType === "cash").reduce((a, s) => a + s.total, 0) +
        allPayments.reduce((a, p) => a + p.amount, 0) -
        allPurchases.reduce((a, p) => a + p.paidAmount, 0) -
        allExpenses.reduce((a, e) => a + e.amount, 0),
    );

    return {
      totalSales, totalPurchases, totalExpenses, totalProfit, netProfit,
      monthSales, monthPurchases, monthExpenses, monthProfit,
      todaySalesTotal, todayExpenses,
      customerDebts, supplierDues, cashBox,
    };
  }),

  auditLog: publicQuery
    .input(z.object({ limit: z.number().int().default(200) }))
    .query(async ({ input }) => {
      const db = getDb();
      return db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(input.limit);
    }),
});

// ---------------- النسخ الاحتياطي ----------------
export const backupRouter = createRouter({
  exportAll: publicQuery.query(async () => {
    const db = getDb();
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: await db.select().from(settings),
      users: await db.select().from(users),
      products: await db.select().from(products),
      services: await db.select().from(services),
      customers: await db.select().from(customers),
      sales: await db.select().from(sales),
      saleItems: await db.select().from(saleItems),
      debts: await db.select().from(debts),
      debtPayments: await db.select().from(debtPayments),
      suppliers: await db.select().from(suppliers),
      purchases: await db.select().from(purchases),
      purchaseItems: await db.select().from(purchaseItems),
      expenses: await db.select().from(expenses),
    };
    return data;
  }),

  importAll: publicQuery
    .input(
      z.object({
        data: z.object({
          settings: z.array(z.any()),
          users: z.array(z.any()),
          products: z.array(z.any()),
          services: z.array(z.any()),
          customers: z.array(z.any()),
          sales: z.array(z.any()),
          saleItems: z.array(z.any()),
          debts: z.array(z.any()),
          debtPayments: z.array(z.any()),
          suppliers: z.array(z.any()),
          purchases: z.array(z.any()),
          purchaseItems: z.array(z.any()),
          expenses: z.array(z.any()),
        }),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const d = input.data;
      // حذف بالترتيب العكسي بسبب المفاتيح الأجنبية
      await db.delete(saleItems);
      await db.delete(purchaseItems);
      await db.delete(debtPayments);
      await db.delete(debts);
      await db.delete(sales);
      await db.delete(purchases);
      await db.delete(expenses);
      await db.delete(products);
      await db.delete(services);
      await db.delete(customers);
      await db.delete(suppliers);
      await db.delete(users);
      await db.delete(settings);

      const fixDate = (v: any) => {
        if (v && typeof v === "object" && !(v instanceof Date) && ("createdAt" in v || "updatedAt" in v || "dueDate" in v)) {
          const c = { ...v };
          for (const k of ["createdAt", "updatedAt", "dueDate"]) {
            if (c[k]) c[k] = new Date(c[k]);
          }
          return c;
        }
        return v;
      };
      const insertAll = async (table: any, rows: any[]) => {
        for (const row of rows) await db.insert(table).values(fixDate(row));
      };
      await insertAll(settings, d.settings);
      await insertAll(users, d.users);
      await insertAll(products, d.products);
      await insertAll(services, d.services);
      await insertAll(customers, d.customers);
      await insertAll(sales, d.sales);
      await insertAll(saleItems, d.saleItems);
      await insertAll(debts, d.debts);
      await insertAll(debtPayments, d.debtPayments);
      await insertAll(suppliers, d.suppliers);
      await insertAll(purchases, d.purchases);
      await insertAll(purchaseItems, d.purchaseItems);
      await insertAll(expenses, d.expenses);
      await audit("", "استيراد نسخة احتياطية", "backup", null, `استعادة ${d.products.length} بضاعة`);
      return { ok: true };
    }),
});
