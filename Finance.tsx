import { useState } from "react";
import {
  Plus,
  Trash2,
  TrendingUp,
  ShoppingCart,
  Receipt,
  PiggyBank,
  Users,
  Truck,
  Wallet,
  ScrollText,
  Banknote,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { PageLoading } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { fmt, fmtDateTime, EXPENSE_CATEGORIES } from "@/lib/format";
import { getSession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export default function Finance() {
  const [tab, setTab] = useState("board");
  return (
    <AppLayout>
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="board" className="gap-2">
            <Wallet className="h-4 w-4" /> اللوحة المالية
          </TabsTrigger>
          <TabsTrigger value="expenses" className="gap-2">
            <Receipt className="h-4 w-4" /> المصروفات
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-2">
            <ScrollText className="h-4 w-4" /> سجل العمليات
          </TabsTrigger>
        </TabsList>
        {tab === "board" ? <BoardTab /> : tab === "expenses" ? <ExpensesTab /> : <AuditTab />}
      </Tabs>
    </AppLayout>
  );
}

function BoardTab() {
  const { data, isLoading } = trpc.dashboard.financeSummary.useQuery();
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  if (isLoading || !data) return <PageLoading />;

  const cards = [
    { label: "إجمالي المبيعات", value: data.totalSales, icon: TrendingUp, color: "text-emerald-600 bg-emerald-50" },
    { label: "إجمالي المشتريات", value: data.totalPurchases, icon: ShoppingCart, color: "text-sky-600 bg-sky-50" },
    { label: "إجمالي المصروفات", value: data.totalExpenses, icon: Receipt, color: "text-orange-600 bg-orange-50" },
    { label: "أرباح المبيعات", value: data.totalProfit, icon: PiggyBank, color: "text-violet-600 bg-violet-50" },
    { label: "الربح الصافي", value: data.netProfit, icon: Banknote, color: data.netProfit >= 0 ? "text-emerald-700 bg-emerald-100" : "text-red-700 bg-red-100" },
    { label: "النقدية في الصندوق", value: data.cashBox, icon: Wallet, color: "text-amber-700 bg-amber-100" },
    { label: "ديون العملاء", value: data.customerDebts, icon: Users, color: "text-red-600 bg-red-50" },
    { label: "مستحقات الموردين", value: data.supplierDues, icon: Truck, color: "text-orange-700 bg-orange-50" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="stat-card">
            <div className={`mb-2 inline-flex rounded-xl p-2 ${c.color}`}>
              <c.icon className="h-5 w-5" />
            </div>
            <div className="text-lg font-black leading-tight">{fmt(c.value)} {cur}</div>
            <div className="mt-1 text-xs font-bold text-stone-500">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="stat-card">
          <h2 className="mb-3 font-black">هذا الشهر</h2>
          <div className="space-y-2 text-sm">
            <Row label="المبيعات" value={`${fmt(data.monthSales)} ${cur}`} />
            <Row label="المشتريات" value={`${fmt(data.monthPurchases)} ${cur}`} />
            <Row label="المصروفات" value={`${fmt(data.monthExpenses)} ${cur}`} />
            <Row label="ربح المبيعات" value={`${fmt(data.monthProfit)} ${cur}`} strong />
            <Row label="الربح الصافي بعد المصروفات" value={`${fmt(data.monthProfit - data.monthExpenses)} ${cur}`} strong accent />
          </div>
        </div>
        <div className="stat-card">
          <h2 className="mb-3 font-black">اليوم</h2>
          <div className="space-y-2 text-sm">
            <Row label="مبيعات اليوم" value={`${fmt(data.todaySalesTotal)} ${cur}`} />
            <Row label="مصروفات اليوم" value={`${fmt(data.todayExpenses)} ${cur}`} />
          </div>
          <p className="mt-4 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-500">
            النقدية في الصندوق = المبيعات النقدية + الدفعات المحصلة من ديون العملاء − المبالغ المدفوعة للموردين − المصروفات.
            جميع الأرقام تُحسب مباشرة من قاعدة البيانات وتتحدث فورياً مع كل عملية.
          </p>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong, accent }: { label: string; value: string; strong?: boolean; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-dashed pb-2">
      <span className="text-stone-500">{label}</span>
      <span className={strong ? `font-black ${accent ? "text-emerald-700" : ""}` : "font-bold"}>{value}</span>
    </div>
  );
}

function ExpensesTab() {
  const user = getSession();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ title: "", category: "عام", amount: "", note: "" });

  const utils = trpc.useUtils();
  const { data: expenses, isLoading } = trpc.expenses.list.useQuery({});
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const invalidate = () => {
    utils.expenses.list.invalidate();
    utils.dashboard.financeSummary.invalidate();
    utils.dashboard.stats.invalidate();
  };
  const createMut = trpc.expenses.create.useMutation({ onSuccess: () => { toast.success("تم تسجيل المصروف"); setDialogOpen(false); setForm({ title: "", category: "عام", amount: "", note: "" }); invalidate(); }, onError: (e) => toast.error(e.message) });
  const deleteMut = trpc.expenses.delete.useMutation({ onSuccess: () => { toast.success("تم حذف المصروف"); invalidate(); }, onError: (e) => toast.error(e.message) });

  const total = (expenses ?? []).reduce((a, e) => a + e.amount, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button onClick={() => setDialogOpen(true)} className="h-11 bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
          <Plus className="ml-2 h-5 w-5" /> تسجيل مصروف
        </Button>
        <span className="text-sm font-bold text-stone-500">الإجمالي: <span className="text-lg font-black text-stone-900">{fmt(total)} {cur}</span></span>
      </div>

      {isLoading ? (
        <PageLoading />
      ) : !expenses?.length ? (
        <p className="py-12 text-center text-sm text-stone-400">لا توجد مصروفات مسجلة</p>
      ) : (
        <div className="space-y-2">
          {expenses.map((e) => (
            <div key={e.id} className="flex items-center gap-3 rounded-xl border bg-white p-3">
              <div className="flex-1 leading-tight">
                <div className="text-sm font-black">
                  {e.title}
                  <Badge variant="secondary" className="mr-2">{e.category}</Badge>
                </div>
                <div className="text-xs text-stone-400">
                  {fmtDateTime(e.createdAt)} {e.note ? `— ${e.note}` : ""}
                </div>
              </div>
              <div className="font-black text-orange-600">{fmt(e.amount)} {cur}</div>
              <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => deleteMut.mutate({ id: e.id, userName: user?.name ?? "" })}>
                <Trash2 className="h-4 w-4 text-red-400" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">تسجيل مصروف جديد</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1.5">
              <Label>البيان *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثال: إيجار المحل" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>التصنيف</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>المبلغ *</Label>
                <Input type="number" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>ملاحظة</Label>
              <Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>إلغاء</Button>
            <Button
              className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400"
              disabled={createMut.isPending}
              onClick={() => {
                if (!form.title.trim()) return toast.error("أدخل بيان المصروف");
                if (!(Number(form.amount) > 0)) return toast.error("أدخل المبلغ");
                createMut.mutate({ title: form.title.trim(), category: form.category, amount: Number(form.amount), note: form.note, userName: user?.name ?? "" });
              }}
            >
              حفظ المصروف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AuditTab() {
  const { data: logs, isLoading } = trpc.dashboard.auditLog.useQuery({ limit: 300 });

  if (isLoading) return <PageLoading />;

  return (
    <div className="space-y-2">
      {!logs?.length ? (
        <p className="py-12 text-center text-sm text-stone-400">لا توجد عمليات مسجلة</p>
      ) : (
        logs.map((l) => (
          <div key={l.id} className="flex items-center gap-3 rounded-xl border bg-white p-3 text-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100">
              <ScrollText className="h-4 w-4 text-stone-500" />
            </div>
            <div className="flex-1 leading-tight">
              <span className="font-black">{l.action}</span>
              <span className="text-stone-500"> — {l.entity}{l.entityId ? ` #${l.entityId}` : ""}</span>
              {l.details ? <div className="text-xs text-stone-400">{l.details}</div> : null}
            </div>
            <div className="text-left text-[11px] text-stone-400">
              {l.userName && <div className="font-bold text-stone-500">{l.userName}</div>}
              {fmtDateTime(l.createdAt)}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
