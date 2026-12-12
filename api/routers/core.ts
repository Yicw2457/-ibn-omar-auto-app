import { z } from "zod";
import { eq, desc, like, and, or } from "drizzle-orm";
import { createRouter, publicQuery } from "../middleware";
import { getDb } from "../queries/connection";
import { settings, users, products, services } from "@db/schema";
import { audit, r2 } from "./helpers";

const moneyVal = z.number().min(0).max(99999999);

// ---------------- المصادقة والمستخدمون ----------------
export const authRouter = createRouter({
  login: publicQuery
    .input(z.object({ username: z.string().min(1), pin: z.string().min(1) }))
    .query(async ({ input }) => {
      const db = getDb();
      const [u] = await db
        .select()
        .from(users)
        .where(and(eq(users.username, input.username), eq(users.pin, input.pin), eq(users.active, true)));
      if (!u) throw new Error("اسم المستخدم أو الرمز السري غير صحيح");
      await audit(u.name, "تسجيل دخول", "users", u.id, "");
      return { id: u.id, name: u.name, username: u.username, role: u.role };
    }),

  usersList: publicQuery.query(async () => {
    const db = getDb();
    const rows = await db
      .select({ id: users.id, name: users.name, username: users.username, role: users.role, active: users.active })
      .from(users)
      .orderBy(desc(users.id));
    return rows;
  }),

  userCreate: publicQuery
    .input(
      z.object({
        name: z.string().min(1).max(100),
        username: z.string().min(2).max(50),
        pin: z.string().min(4).max(20),
        role: z.enum(["admin", "cashier"]),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [existing] = await db.select().from(users).where(eq(users.username, input.username));
      if (existing) throw new Error("اسم المستخدم موجود مسبقاً");
      const [res] = await db.insert(users).values(input);
      await audit("", "إضافة مستخدم", "users", Number(res.insertId), input.name);
      return { id: Number(res.insertId) };
    }),

  userUpdate: publicQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(100),
        pin: z.string().max(20).default(""),
        role: z.enum(["admin", "cashier"]),
        active: z.boolean(),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, pin, ...rest } = input;
      // الرمز الفارغ أو 0000 يعني الإبقاء على الرمز الحالي
      const patch = pin && pin !== "0000" ? { ...rest, pin } : rest;
      await db.update(users).set(patch).where(eq(users.id, id));
      await audit("", "تعديل مستخدم", "users", id, input.name);
      return { ok: true };
    }),

  userDelete: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [u] = await db.select().from(users).where(eq(users.id, input.id));
      if (!u) throw new Error("المستخدم غير موجود");
      if (u.role === "admin") {
        const admins = await db.select().from(users).where(eq(users.role, "admin"));
        if (admins.length <= 1) throw new Error("لا يمكن حذف آخر مدير للنظام");
      }
      await db.delete(users).where(eq(users.id, input.id));
      await audit("", "حذف مستخدم", "users", input.id, u.name);
      return { ok: true };
    }),
});

// ---------------- الإعدادات ----------------
export const settingsRouter = createRouter({
  get: publicQuery.query(async () => {
    const db = getDb();
    const [row] = await db.select().from(settings).limit(1);
    if (!row) {
      await db.insert(settings).values({});
      const [fresh] = await db.select().from(settings).limit(1);
      return fresh;
    }
    return row;
  }),

  update: publicQuery
    .input(
      z.object({
        shopName: z.string().min(1).max(255),
        shopNameEn: z.string().max(255).default(""),
        phone: z.string().max(50).default(""),
        address: z.string().max(500).default(""),
        currency: z.string().min(1).max(20),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [row] = await db.select().from(settings).limit(1);
      if (row) await db.update(settings).set(input).where(eq(settings.id, row.id));
      else await db.insert(settings).values(input);
      await audit("", "تعديل إعدادات", "settings", row?.id ?? 1, input.shopName);
      return { ok: true };
    }),
});

// ---------------- المخزون ----------------
export const productsRouter = createRouter({
  list: publicQuery
    .input(
      z.object({
        search: z.string().default(""),
        category: z.string().default("all"),
        lowStockOnly: z.boolean().default(false),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conds = [];
      if (input.search) {
        const s = `%${input.search}%`;
        conds.push(or(like(products.name, s), like(products.manufacturer, s), like(products.model, s)));
      }
      if (input.category !== "all") conds.push(eq(products.category, input.category));
      let rows = await db
        .select()
        .from(products)
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(products.createdAt));
      if (input.lowStockOnly) rows = rows.filter((r) => r.quantity <= r.minQuantity);
      return rows;
    }),

  create: publicQuery
    .input(
      z.object({
        name: z.string().min(1).max(255),
        category: z.string().min(1).max(100),
        manufacturer: z.string().max(255).default(""),
        model: z.string().max(255).default(""),
        purchasePrice: moneyVal,
        salePrice: moneyVal,
        quantity: z.number().int().min(0).max(999999),
        minQuantity: z.number().int().min(0).max(999999).default(3),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [res] = await db.insert(products).values({
        ...input,
        purchasePrice: r2(input.purchasePrice),
        salePrice: r2(input.salePrice),
      });
      await audit("", "إضافة بضاعة", "products", Number(res.insertId), input.name);
      return { id: Number(res.insertId) };
    }),

  update: publicQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(255),
        category: z.string().min(1).max(100),
        manufacturer: z.string().max(255).default(""),
        model: z.string().max(255).default(""),
        purchasePrice: moneyVal,
        salePrice: moneyVal,
        quantity: z.number().int().min(0).max(999999),
        minQuantity: z.number().int().min(0).max(999999).default(3),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...rest } = input;
      await db
        .update(products)
        .set({ ...rest, purchasePrice: r2(rest.purchasePrice), salePrice: r2(rest.salePrice) })
        .where(eq(products.id, id));
      await audit("", "تعديل بضاعة", "products", id, input.name);
      return { ok: true };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [p] = await db.select().from(products).where(eq(products.id, input.id));
      if (!p) throw new Error("القطعة غير موجودة");
      await db.delete(products).where(eq(products.id, input.id));
      await audit("", "حذف بضاعة", "products", input.id, p.name);
      return { ok: true };
    }),

  categories: publicQuery.query(async () => {
    const db = getDb();
    const rows = await db.select({ category: products.category }).from(products);
    return [...new Set(rows.map((r) => r.category))];
  }),
});

// ---------------- الخدمات ----------------
export const servicesRouter = createRouter({
  list: publicQuery.query(async () => {
    const db = getDb();
    return db.select().from(services).orderBy(desc(services.createdAt));
  }),

  create: publicQuery
    .input(
      z.object({
        name: z.string().min(1).max(255),
        description: z.string().default(""),
        price: moneyVal,
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [res] = await db.insert(services).values({ ...input, price: r2(input.price), description: input.description || "" });
      await audit("", "إضافة خدمة", "services", Number(res.insertId), input.name);
      return { id: Number(res.insertId) };
    }),

  update: publicQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(255),
        description: z.string().default(""),
        price: moneyVal,
        active: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...rest } = input;
      await db.update(services).set({ ...rest, price: r2(rest.price), description: rest.description || "" }).where(eq(services.id, id));
      await audit("", "تعديل خدمة", "services", id, input.name);
      return { ok: true };
    }),

  delete: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [s] = await db.select().from(services).where(eq(services.id, input.id));
      if (!s) throw new Error("الخدمة غير موجودة");
      await db.delete(services).where(eq(services.id, input.id));
      await audit("", "حذف خدمة", "services", input.id, s.name);
      return { ok: true };
    }),
});
