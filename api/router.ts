import { createRouter, publicQuery } from "./middleware";
import { authRouter, settingsRouter, productsRouter, servicesRouter } from "./routers/core";
import { customersRouter, debtsRouter, salesRouter } from "./routers/transactions";
import {
  suppliersRouter,
  purchasesRouter,
  expensesRouter,
  dashboardRouter,
  backupRouter,
} from "./routers/finance";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  settings: settingsRouter,
  products: productsRouter,
  services: servicesRouter,
  customers: customersRouter,
  debts: debtsRouter,
  sales: salesRouter,
  suppliers: suppliersRouter,
  purchases: purchasesRouter,
  expenses: expensesRouter,
  dashboard: dashboardRouter,
  backup: backupRouter,
});

export type AppRouter = typeof appRouter;
