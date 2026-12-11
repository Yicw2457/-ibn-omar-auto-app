import AppLayout from "@/components/AppLayout";
import { PageLoading } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { fmt, fmtDateTime } from "@/lib/format";
import {
  TrendingUp,
  Package,
  AlertTriangle,
  Wallet,
  Receipt,
  Users,
  Truck,
  ArrowUpLeft,
} from "lucide-react";
import { Link } from "react-router";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Badge } from "@/components/ui/badge";

export default function Dashboard() {
  const { data, isLoading } = trpc.dashboard.stats.useQuery();
  const { data: settings } = trpc.settings.get.useQuery();

  if (isLoading || !data) return <AppLayout><PageLoading /></AppLayout>;
  const cur = settings?.currency ?? "ريال";

  const stats = [
    { label: "مبيعات اليوم", value: `${fmt(data.todayTotal)} ${cur}`, sub: `ربح ${fmt(data.todayProfit)}`, icon: TrendingUp, color: "text-emerald-600 bg-emerald-50" },
    { label: "مبيعات الشهر", value: `${fmt(data.monthTotal)} ${cur}`, sub: `ربح ${fmt(data.monthProfit)}`, icon: Receipt, color: "text-amber-600 bg-amber-50" },
    { label: "قيمة المخزون", value: `${fmt(data.inventoryValue)} ${cur}`, sub: `${data.productCount} صنف`, icon: Package, color: "text-sky-600 bg-sky-50" },
    { label: "النقدية في الصندوق", value: `${fmt(data.cashBox)} ${cur}`, sub: "محسوبة تلقائياً", icon: Wallet, color: "text-violet-600 bg-violet-50" },
    { label: "ديون العملاء", value: `${fmt(data.customerDebtsTotal)} ${cur}`, sub: "مستحقة التحصيل", icon: Users, color: "text-red-600 bg-red-50" },
    { label: "مستحقات الموردين", value: `${fmt(data.supplierDuesTotal)} ${cur}`, sub: "واجبة السداد", icon: Truck, color: "text-orange-600 bg-orange-50" },
  ];

  return (
    <AppLayout>
      <div className="space-y-4">
        {data.lowStockCount > 0 && (
          <Link
            to="/inventory?low=1"
            className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 font-bold text-amber-900"
          >
            <AlertTriangle className="h-6 w-6 shrink-0" />
            <span className="flex-1">
              {data.lowStockCount} صنف وصل إلى حد الطلب الأدنى — اضغط لعرضها
            </span>
            <ArrowUpLeft className="h-5 w-5" />
          </Link>
        )}

        {/* بطاقات الإحصائيات */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {stats.map((s) => (
            <div key={s.label} className="stat-card">
              <div className={`mb-2 inline-flex rounded-xl p-2 ${s.color}`}>
                <s.icon className="h-5 w-5" />
              </div>
              <div className="text-lg font-black leading-tight">{s.value}</div>
              <div className="mt-1 text-xs font-bold text-stone-500">{s.label}</div>
              <div className="text-[11px] text-stone-400">{s.sub}</div>
            </div>
          ))}
        </div>

        {/* الرسم البياني */}
        <div className="stat-card">
          <h2 className="mb-4 font-black">مبيعات آخر 7 أيام</h2>
          <div className="h-56" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.chart} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} stroke="#a8a29e" />
                <YAxis tick={{ fontSize: 11 }} stroke="#a8a29e" width={40} />
                <Tooltip
                  formatter={(v: number) => [`${fmt(v)} ${cur}`, "المبيعات"]}
                  contentStyle={{ borderRadius: 12, border: "1px solid #e7e5e4", fontFamily: "Cairo", direction: "rtl" }}
                />
                <Bar dataKey="total" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* الأكثر مبيعاً */}
          <div className="stat-card">
            <h2 className="mb-3 font-black">الأكثر مبيعاً</h2>
            {data.topProducts.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-400">لا توجد مبيعات بعد</p>
            ) : (
              <div className="space-y-2">
                {data.topProducts.map((p, i) => (
                  <div key={p.id} className="flex items-center gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-900 text-xs font-black text-white">
                      {i + 1}
                    </span>
                    <div className="flex-1 leading-tight">
                      <div className="text-sm font-bold">{p.name}</div>
                      <div className="text-[11px] text-stone-400">{p.category}</div>
                    </div>
                    <Badge variant="secondary">{p.quantity} مبيع</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* أحدث الفواتير */}
          <div className="stat-card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-black">أحدث الفواتير</h2>
              <Link to="/sale?tab=history" className="text-xs font-bold text-amber-700">عرض الكل</Link>
            </div>
            {data.recentSales.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-400">لا توجد فواتير بعد</p>
            ) : (
              <div className="space-y-2">
                {data.recentSales.map((s) => (
                  <div key={s.id} className="flex items-center gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
                    <div className="flex-1 leading-tight">
                      <div className="text-sm font-bold">فاتورة #{s.id} — {s.customerName || "عميل نقدي"}</div>
                      <div className="text-[11px] text-stone-400">{fmtDateTime(s.createdAt)}</div>
                    </div>
                    <div className="text-left">
                      <div className="text-sm font-black">{fmt(s.total)} {cur}</div>
                      <Badge className={s.paymentType === "debt" ? "bg-red-100 text-red-700 hover:bg-red-100" : "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"}>
                        {s.paymentType === "debt" ? "آجل" : "نقداً"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* أوشكت على النفاد */}
        {data.lowStock.length > 0 && (
          <div className="stat-card">
            <h2 className="mb-3 font-black">بضائع أوشكت على النفاد</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {data.lowStock.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                  <div className="leading-tight">
                    <div className="text-sm font-bold">{p.name}</div>
                    <div className="text-[11px] text-stone-500">{p.category}</div>
                  </div>
                  <Badge className="bg-amber-500 font-black text-white hover:bg-amber-500">
                    متبقي {p.quantity}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
