import { z } from "zod";
import { eq, desc, and, gte, lte, like, inArray } from "drizzle-orm";
import { createRouter, publicQuery } from "../middleware";
import { getDb } from "../queries/connection";
import {
  customers,
  debts,
  debtPayments,
  sales,
  saleItems,
  products,
  services,
} from "@db/schema";
import { audit, r2 } from "./helpers";

const moneyVal = z.number().min(0).max(99999999);

// ---------------- العملاء ----------------
export const customersRouter = createRouter({
  list: publicQuery
    .input(z.object({ search: z.string().default("") }))
    .query(async ({ input }) => {
      const db = getDb();
      const conds = input.search
        ? [orLike(customers.name, input.search), orLike(customers.phone, input.search)]
        : [];
      const rows = await db
        .select()
        .from(customers)
        .where(conds.length ? and(...conds.map((c) => c)) : undefined)
        .orderBy(desc(customers.createdAt));
      // إجمالي الديون المتبقية لكل عميل
      const allDebts = await db.select().from(debts);
      const payments = await db.select().from(debtPayments);
      const paidByCustomer = new Map<number, number>();
      for (const p of payments) {
        paidByCustomer.set(p.customerId, (paidByCustomer.get(p.customerId) ?? 0) + p.amount);
      }
      const totalByCustomer = new Map<number, number>();
      for (const d of allDebts) {
        totalByCustomer.set(d.customerId, (totalByCustomer.get(d.customerId) ?? 0) + d.totalAmount);
      }
      return rows.map((c) => {
        const total = totalByCustomer.get(c.id) ?? 0;
        const paid = paidByCustomer.get(c.id) ?? 0;
        return { ...c, debtTotal: r2(total), debtPaid: r2(paid), debtRemaining: r2(Math.max(0, total - paid)) };
      });
    }),

  create: publicQuery
    .input(
      z.object({
        name: z.string().min(1).max(255),
        phone: z.string().max(50).default(""),
        notes: z.string().max(500).default(""),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [res] = await db.insert(customers).values(input);
      await audit("", "إضافة عميل", "customers", Number(res.insertId), input.name);
      return { id: Number(res.insertId) };
    }),

  update: publicQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(255),
        phone: z.string().max(50).default(""),
        notes: z.string().max(500).default(""),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...rest } = input;
      await db.update(customers).set(rest).where(eq(customers.id, id));
      await audit("", "تعديل عميل", "customers", id, input.name);
      return { ok: true };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const open = await db.select().from(debts).where(and(eq(debts.customerId, input.id), eq(debts.status, "open")));
      if (open.length) throw new Error("لا يمكن حذف عميل لديه ديون مفتوحة");
      await db.delete(customers).where(eq(customers.id, input.id));
      await audit("", "حذف عميل", "customers", input.id, "");
      return { ok: true };
    }),

  statement: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = getDb();
      const [customer] = await db.select().from(customers).where(eq(customers.id, input.id));
      if (!customer) throw new Error("العميل غير موجود");
      const customerDebts = await db.select().from(debts).where(eq(debts.customerId, input.id)).orderBy(desc(debts.createdAt));
      const payments = await db
        .select()
        .from(debtPayments)
        .where(eq(debtPayments.customerId, input.id))
        .orderBy(desc(debtPayments.createdAt));
      const custSales = await db.select().from(sales).where(eq(sales.customerId, input.id)).orderBy(desc(sales.createdAt));
      let allItems: typeof saleItems.$inferSelect[] = [];
      if (custSales.length) {
        allItems = await db.select().from(saleItems).where(
          inArray(
            saleItems.saleId,
            custSales.map((s) => s.id),
          ),
        );
      }
      const totalDebt = customerDebts.reduce((a, d) => a + d.totalAmount, 0);
      const totalPaid = payments.reduce((a, p) => a + p.amount, 0);
      return {
        customer,
        debts: customerDebts,
        payments,
        sales: custSales.map((s) => ({ ...s, items: allItems.filter((i) => i.saleId === s.id) })),
        totalDebt: r2(totalDebt),
        totalPaid: r2(totalPaid),
        remaining: r2(Math.max(0, totalDebt - totalPaid)),
      };
    }),
});

function orLike(col: typeof customers.name | typeof customers.phone, search: string) {
  return like(col, `%${search}%`);
}

// ---------------- الديون ----------------
export const debtsRouter = createRouter({
  list: publicQuery
    .input(z.object({ status: z.enum(["all", "open", "paid"]).default("all") }))
    .query(async ({ input }) => {
      const db = getDb();
      const conds = input.status === "all" ? [] : [eq(debts.status, input.status)];
      const rows = await db
        .select({ debt: debts, customerName: customers.name, customerPhone: customers.phone })
        .from(debts)
        .leftJoin(customers, eq(debts.customerId, customers.id))
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(debts.createdAt));
      return rows.map((r) => ({
        ...r.debt,
        customerName: r.customerName ?? "",
        customerPhone: r.customerPhone ?? "",
        remaining: r2(Math.max(0, r.debt.totalAmount - r.debt.paidAmount)),
      }));
    }),

  create: publicQuery
    .input(
      z.object({
        customerId: z.number().int().positive(),
        description: z.string().max(500).default(""),
        totalAmount: moneyVal,
        dueDate: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const due = input.dueDate ? new Date(input.dueDate) : null;
      const [res] = await db.insert(debts).values({
        customerId: input.customerId,
        description: input.description,
        totalAmount: r2(input.totalAmount),
        dueDate: due,
      });
      await audit("", "إضافة دين", "debts", Number(res.insertId), input.description);
      return { id: Number(res.insertId) };
    }),

  addPayment: publicQuery
    .input(
      z.object({
        debtId: z.number().int().positive(),
        amount: moneyVal,
        note: z.string().max(500).default(""),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [d] = await db.select().from(debts).where(eq(debts.id, input.debtId));
      if (!d) throw new Error("الدين غير موجود");
      if (d.status === "paid") throw new Error("هذا الدين مسدد بالكامل");
      const newPaid = r2(d.paidAmount + input.amount);
      if (newPaid > d.totalAmount + 0.001) throw new Error("مبلغ الدفعة أكبر من المتبقي");
      await db.insert(debtPayments).values({
        debtId: d.id,
        customerId: d.customerId,
        amount: r2(input.amount),
        note: input.note,
      });
      await db
        .update(debts)
        .set({ paidAmount: newPaid, status: newPaid >= d.totalAmount - 0.001 ? "paid" : "open" })
        .where(eq(debts.id, d.id));
      await audit("", "سداد دفعة", "debts", d.id, `${input.amount}`);
      return { ok: true };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.delete(debtPayments).where(eq(debtPayments.debtId, input.id));
      await db.delete(debts).where(eq(debts.id, input.id));
      await audit("", "حذف دين", "debts", input.id, "");
      return { ok: true };
    }),
});

// ---------------- المبيعات ----------------
const saleItemInput = z.object({
  productId: z.number().int().positive().optional(),
  serviceId: z.number().int().positive().optional(),
  quantity: z.number().int().min(1).max(999999),
  unitPrice: moneyVal.optional(),
});

export const salesRouter = createRouter({
  create: publicQuery
    .input(
      z.object({
        customerName: z.string().max(255).default(""),
        customerPhone: z.string().max(50).default(""),
        customerId: z.number().int().positive().optional(),
        paymentType: z.enum(["cash", "debt"]),
        userName: z.string().max(100).default(""),
        items: z.array(saleItemInput).min(1),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      let total = 0;
      let costTotal = 0;
      const resolved: Array<{
        productId?: number;
        serviceId?: number;
        itemName: string;
        unitPrice: number;
        costPrice: number;
        quantity: number;
        total: number;
      }> = [];

      for (const item of input.items) {
        if (item.productId) {
          const [p] = await db.select().from(products).where(eq(products.id, item.productId));
          if (!p) throw new Error("قطعة غير موجودة في المخزون");
          if (p.quantity < item.quantity) throw new Error(`الكمية غير كافية للقطعة: ${p.name} (المتاح: ${p.quantity})`);
          const unitPrice = r2(item.unitPrice ?? p.salePrice);
          const lineTotal = r2(unitPrice * item.quantity);
          total += lineTotal;
          costTotal += r2(p.purchasePrice * item.quantity);
          resolved.push({
            productId: p.id,
            itemName: p.name,
            unitPrice,
            costPrice: p.purchasePrice,
            quantity: item.quantity,
            total: lineTotal,
          });
        } else if (item.serviceId) {
          const [s] = await db.select().from(services).where(eq(services.id, item.serviceId));
          if (!s) throw new Error("خدمة غير موجودة");
          const unitPrice = r2(item.unitPrice ?? s.price);
          const lineTotal = r2(unitPrice * item.quantity);
          total += lineTotal;
          resolved.push({
            serviceId: s.id,
            itemName: s.name,
            unitPrice,
            costPrice: 0,
            quantity: item.quantity,
            total: lineTotal,
          });
        } else {
          throw new Error("كل عنصر يجب أن يكون قطعة أو خدمة");
        }
      }

      total = r2(total);
      costTotal = r2(costTotal);
      const profit = r2(total - costTotal);

      if (input.paymentType === "debt" && !input.customerId) {
        throw new Error("يجب اختيار العميل عند البيع بالدين");
      }

      // خصم الكميات من المخزون أولاً (بعد التحقق من الكفاية لكل البنود)
      for (const item of input.items) {
        if (item.productId) {
          const [p] = await db.select().from(products).where(eq(products.id, item.productId));
          if (p) await db.update(products).set({ quantity: p.quantity - item.quantity }).where(eq(products.id, p.id));
        }
      }

      const [saleRes] = await db.insert(sales).values({
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerId: input.customerId ?? null,
        total,
        costTotal,
        profit,
        paymentType: input.paymentType,
        userName: input.userName,
      });
      const saleId = Number(saleRes.insertId);

      await db.insert(saleItems).values(resolved.map((r) => ({ ...r, saleId })));

      if (input.paymentType === "debt" && input.customerId) {
        await db.insert(debts).values({
          customerId: input.customerId,
          saleId: saleId,
          description: `فاتورة بيع رقم ${saleId}`,
          totalAmount: total,
          paidAmount: 0,
        });
      }

      await audit(input.userName, "إنشاء فاتورة بيع", "sales", saleId, `إجمالي ${total}`);
      return { id: saleId, total, profit };
    }),

  list: publicQuery
    .input(
      z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        limit: z.number().int().default(200),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conds = [];
      if (input.from) conds.push(gte(sales.createdAt, new Date(input.from)));
      if (input.to) {
        const to = new Date(input.to);
        to.setHours(23, 59, 59, 999);
        conds.push(lte(sales.createdAt, to));
      }
      const rows = await db
        .select()
        .from(sales)
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(sales.createdAt))
        .limit(input.limit);
      if (!rows.length) return [];
      const items = await db
        .select()
        .from(saleItems)
        .where(
          inArray(
            saleItems.saleId,
            rows.map((r) => r.id),
          ),
        );
      return rows.map((s) => ({ ...s, items: items.filter((i) => i.saleId === s.id) }));
    }),

  get: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = getDb();
      const [s] = await db.select().from(sales).where(eq(sales.id, input.id));
      if (!s) throw new Error("الفاتورة غير موجودة");
      const items = await db.select().from(saleItems).where(eq(saleItems.saleId, s.id));
      let customer = null;
      if (s.customerId) {
        const [c] = await db.select().from(customers).where(eq(customers.id, s.customerId));
        customer = c ?? null;
      }
      return { ...s, items, customer };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive(), userName: z.string().default("") }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [s] = await db.select().from(sales).where(eq(sales.id, input.id));
      if (!s) throw new Error("الفاتورة غير موجودة");
      const items = await db.select().from(saleItems).where(eq(saleItems.saleId, s.id));
      // إرجاع الكميات للمخزون
      for (const item of items) {
        if (item.productId) {
          const [p] = await db.select().from(products).where(eq(products.id, item.productId));
          if (p) await db.update(products).set({ quantity: p.quantity + item.quantity }).where(eq(products.id, p.id));
        }
      }
      // حذف الديون المرتبطة بالفاتورة ودفعاتها
      const linked = await db.select().from(debts).where(eq(debts.saleId, s.id));
      for (const d of linked) {
        await db.delete(debtPayments).where(eq(debtPayments.debtId, d.id));
        await db.delete(debts).where(eq(debts.id, d.id));
      }
      await db.delete(sales).where(eq(sales.id, s.id));
      await audit(input.userName, "حذف فاتورة بيع", "sales", s.id, `إجمالي ${s.total}`);
      return { ok: true };
    }),
});
