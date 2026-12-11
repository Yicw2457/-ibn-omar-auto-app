import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Users,
  HandCoins,
  FileText,
  Banknote,
  Printer,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { PageLoading, ConfirmDialog, EmptyState } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { fmt, fmtDate, fmtDateTime } from "@/lib/format";
const loadExport = () => import("@/lib/export");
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
import { toast } from "sonner";

type CustomerRow = {
  id: number;
  name: string;
  phone: string;
  notes: string;
  debtTotal: number;
  debtPaid: number;
  debtRemaining: number;
};

export default function Debts() {
  const [tab, setTab] = useState("customers");
  return (
    <AppLayout>
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="customers" className="gap-2">
            <Users className="h-4 w-4" /> العملاء
          </TabsTrigger>
          <TabsTrigger value="ledger" className="gap-2">
            <HandCoins className="h-4 w-4" /> سجل الديون
          </TabsTrigger>
        </TabsList>
        {tab === "customers" ? <CustomersTab /> : <LedgerTab />}
      </Tabs>
    </AppLayout>
  );
}

// ---------------- العملاء ----------------
function CustomersTab() {
  const [search, setSearch] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [deleting, setDeleting] = useState<CustomerRow | null>(null);
  const [statementId, setStatementId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", notes: "" });

  const utils = trpc.useUtils();
  const { data: customers, isLoading } = trpc.customers.list.useQuery({ search });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const invalidate = () => {
    utils.customers.list.invalidate();
    utils.dashboard.stats.invalidate();
    utils.debts.list.invalidate();
  };
  const createMut = trpc.customers.create.useMutation({ onSuccess: () => { toast.success("تمت إضافة العميل"); setEditOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const updateMut = trpc.customers.update.useMutation({ onSuccess: () => { toast.success("تم تعديل العميل"); setEditOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const deleteMut = trpc.customers.delete.useMutation({ onSuccess: () => { toast.success("تم حذف العميل"); invalidate(); }, onError: (e) => toast.error(e.message) });

  const openAdd = () => { setEditing(null); setForm({ name: "", phone: "", notes: "" }); setEditOpen(true); };
  const openEdit = (c: CustomerRow) => { setEditing(c); setForm({ name: c.name, phone: c.phone, notes: c.notes }); setEditOpen(true); };

  const totalRemaining = (customers ?? []).reduce((a, c) => a + c.debtRemaining, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو الهاتف..." className="h-11 pr-9" />
        </div>
        <Button onClick={openAdd} className="h-11 bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
          <Plus className="ml-2 h-5 w-5" /> إضافة عميل
        </Button>
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-[#1C1917] p-4 text-white">
        <span className="font-bold">إجمالي ديون العملاء</span>
        <span className="text-xl font-black text-amber-400">{fmt(totalRemaining)} {cur}</span>
      </div>

      {isLoading ? (
        <PageLoading />
      ) : !customers?.length ? (
        <EmptyState title="لا يوجد عملاء" hint="أضف عملاءك لتسجيل الديون والحسابات الآجلة" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {customers.map((c) => (
            <div key={c.id} className="stat-card">
              <div className="flex items-start justify-between">
                <button onClick={() => setStatementId(c.id)} className="flex flex-1 items-center gap-3 text-right">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-stone-900 font-black text-white">
                    {c.name.slice(0, 1)}
                  </div>
                  <div className="flex-1 leading-tight">
                    <div className="font-black">{c.name}</div>
                    <div className="text-xs text-stone-400">{c.phone || "—"}</div>
                  </div>
                </button>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEdit(c)}>
                    <Pencil className="h-4 w-4 text-stone-500" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(c)}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
              <button
                onClick={() => setStatementId(c.id)}
                className={`mt-3 flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-sm font-black ${c.debtRemaining > 0 ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}
              >
                <span>كشف الحساب</span>
                <span>{c.debtRemaining > 0 ? `متبقي ${fmt(c.debtRemaining)} ${cur}` : "لا ديون"}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* إضافة/تعديل عميل */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">{editing ? "تعديل عميل" : "إضافة عميل جديد"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1.5">
              <Label>اسم العميل *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>رقم الهاتف</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" />
            </div>
            <div className="space-y-1.5">
              <Label>ملاحظات</Label>
              <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>إلغاء</Button>
            <Button
              className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400"
              disabled={createMut.isPending || updateMut.isPending}
              onClick={() => {
                if (!form.name.trim()) return toast.error("أدخل اسم العميل");
                if (editing) updateMut.mutate({ id: editing.id, ...form, name: form.name.trim() });
                else createMut.mutate({ ...form, name: form.name.trim() });
              }}
            >
              حفظ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title={`حذف العميل "${deleting?.name}"؟`}
        description="لا يمكن حذف عميل لديه ديون مفتوحة."
        onConfirm={() => deleting && deleteMut.mutate({ id: deleting.id })}
      />

      {statementId !== null && <StatementDialog id={statementId} onClose={() => setStatementId(null)} />}
    </div>
  );
}

// ---------------- كشف الحساب ----------------
function StatementDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.customers.statement.useQuery({ id });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const [payDebtId, setPayDebtId] = useState<number | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [newDebtOpen, setNewDebtOpen] = useState(false);
  const [debtForm, setDebtForm] = useState({ description: "", totalAmount: "", dueDate: "" });

  const invalidate = () => {
    utils.customers.statement.invalidate({ id });
    utils.customers.list.invalidate();
    utils.debts.list.invalidate();
    utils.dashboard.stats.invalidate();
  };
  const payMut = trpc.debts.addPayment.useMutation({ onSuccess: () => { toast.success("تم تسجيل الدفعة"); setPayDebtId(null); setPayAmount(""); setPayNote(""); invalidate(); }, onError: (e) => toast.error(e.message) });
  const newDebtMut = trpc.debts.create.useMutation({ onSuccess: () => { toast.success("تم تسجيل الدين"); setNewDebtOpen(false); setDebtForm({ description: "", totalAmount: "", dueDate: "" }); invalidate(); }, onError: (e) => toast.error(e.message) });
  const deleteDebtMut = trpc.debts.delete.useMutation({ onSuccess: () => { toast.success("تم حذف الدين"); invalidate(); }, onError: (e) => toast.error(e.message) });

  const print = () => window.print();

  const shareStatement = async () => {
    if (!data) return;
    const text = [
      `${settings?.shopName} — كشف حساب`,
      `العميل: ${data.customer.name} ${data.customer.phone ? `- ${data.customer.phone}` : ""}`,
      `إجمالي الديون: ${fmt(data.totalDebt)} ${cur}`,
      `المسدد: ${fmt(data.totalPaid)} ${cur}`,
      `المتبقي: ${fmt(data.remaining)} ${cur}`,
      "--- التفاصيل ---",
      ...data.debts.map((d) => `${d.description || "دين"}: ${fmt(d.totalAmount)} (مسدد ${fmt(d.paidAmount)}) — ${d.status === "paid" ? "مسدد" : "مفتوح"}`),
    ].join("\n");
    if (navigator.share) {
      try {
        await navigator.share({ title: `كشف حساب ${data.customer.name}`, text });
        return;
      } catch { /* cancelled */ }
    }
    await navigator.clipboard.writeText(text);
    toast.success("تم نسخ الكشف للمشاركة");
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-right">كشف حساب عميل</DialogTitle>
        </DialogHeader>
        {isLoading || !data ? (
          <PageLoading />
        ) : (
          <div className="space-y-4">
            <div className="print-area rounded-xl border p-4">
              <div className="text-center">
                <div className="font-black">{settings?.shopName}</div>
                <div className="text-xs text-stone-400">كشف حساب — {fmtDate(new Date())}</div>
              </div>
              <div className="mt-3 rounded-xl bg-stone-50 p-3">
                <div className="font-black">{data.customer.name}</div>
                <div className="text-xs text-stone-500">{data.customer.phone || "—"} {data.customer.notes ? `— ${data.customer.notes}` : ""}</div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-stone-50 p-2">
                  <div className="text-stone-400">إجمالي الدين</div>
                  <div className="font-black">{fmt(data.totalDebt)}</div>
                </div>
                <div className="rounded-lg bg-emerald-50 p-2">
                  <div className="text-emerald-600">المسدد</div>
                  <div className="font-black text-emerald-700">{fmt(data.totalPaid)}</div>
                </div>
                <div className="rounded-lg bg-red-50 p-2">
                  <div className="text-red-600">المتبقي</div>
                  <div className="font-black text-red-700">{fmt(data.remaining)}</div>
                </div>
              </div>

              <h3 className="mt-4 mb-2 font-black">الديون</h3>
              {data.debts.length === 0 && <p className="text-sm text-stone-400">لا توجد ديون مسجلة</p>}
              <div className="space-y-2">
                {data.debts.map((d) => {
                  const remaining = Math.max(0, d.totalAmount - d.paidAmount);
                  return (
                    <div key={d.id} className="rounded-lg border p-2.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{d.description || `دين #${d.id}`}</span>
                        <Badge className={d.status === "paid" ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : "bg-red-100 text-red-700 hover:bg-red-100"}>
                          {d.status === "paid" ? "مسدد" : "مفتوح"}
                        </Badge>
                      </div>
                      <div className="mt-1 text-xs text-stone-500">
                        {fmtDate(d.createdAt)} — إجمالي {fmt(d.totalAmount)} — مسدد {fmt(d.paidAmount)} — متبقي <span className="font-black text-red-600">{fmt(remaining)}</span>
                        {d.dueDate ? ` — استحقاق ${fmtDate(d.dueDate)}` : ""}
                      </div>
                      {d.status === "open" && (
                        <div className="mt-2 flex gap-2">
                          <Button size="sm" className="h-8 bg-emerald-600 text-white hover:bg-emerald-500" onClick={() => { setPayDebtId(d.id); setPayAmount(String(remaining)); }}>
                            <Banknote className="ml-1 h-4 w-4" /> سداد دفعة
                          </Button>
                          <Button size="sm" variant="ghost" className="h-8 text-red-500" onClick={() => deleteDebtMut.mutate({ id: d.id })}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <h3 className="mt-4 mb-2 font-black">سجل الدفعات</h3>
              {data.payments.length === 0 && <p className="text-sm text-stone-400">لا توجد دفعات</p>}
              <div className="space-y-1.5">
                {data.payments.map((p) => (
                  <div key={p.id} className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 text-sm">
                    <span>{fmtDateTime(p.createdAt)} {p.note ? `— ${p.note}` : ""}</span>
                    <span className="font-black text-emerald-700">{fmt(p.amount)} {cur}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setNewDebtOpen(true)} className="bg-amber-500 text-stone-950 hover:bg-amber-400">
                <Plus className="ml-2 h-4 w-4" /> تسجيل دين يدوي
              </Button>
              <Button variant="outline" onClick={print}>
                <Printer className="ml-2 h-4 w-4" /> طباعة
              </Button>
              <Button variant="outline" onClick={shareStatement}>مشاركة</Button>
              <Button
                variant="outline"
                onClick={() =>
                  loadExport().then((m) => m.statementPDF(
                    "كشف حساب عميل",
                    [
                      { label: "إجمالي الدين", value: `${fmt(data.totalDebt)} ${cur}` },
                      { label: "إجمالي المسدد", value: `${fmt(data.totalPaid)} ${cur}` },
                      { label: "المبلغ المتبقي", value: `${fmt(data.remaining)} ${cur}` },
                      ...data.debts.map((d) => ({
                        label: `${d.description || "دين"} — ${d.status === "paid" ? "مسدد" : "مفتوح"}`,
                        value: `${fmt(d.totalAmount)} / مسدد ${fmt(d.paidAmount)}`,
                      })),
                    ],
                    settings?.shopName ?? "",
                    data.customer.name,
                    data.customer.phone,
                  ))
                }
              >
                <FileText className="ml-2 h-4 w-4 text-red-600" /> PDF
              </Button>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>إغلاق</Button>
        </DialogFooter>
      </DialogContent>

      {/* سداد دفعة */}
      <Dialog open={payDebtId !== null} onOpenChange={() => setPayDebtId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">تسجيل دفعة سداد</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1.5">
              <Label>المبلغ *</Label>
              <Input type="number" inputMode="decimal" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>ملاحظة</Label>
              <Input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="اختياري" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPayDebtId(null)}>إلغاء</Button>
            <Button
              className="bg-emerald-600 text-white hover:bg-emerald-500"
              disabled={payMut.isPending}
              onClick={() => payDebtId !== null && payMut.mutate({ debtId: payDebtId, amount: Number(payAmount) || 0, note: payNote })}
            >
              تأكيد السداد
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دين يدوي */}
      <Dialog open={newDebtOpen} onOpenChange={setNewDebtOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">تسجيل دين يدوي</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1.5">
              <Label>البيان (ما أخذه العميل)</Label>
              <Input value={debtForm.description} onChange={(e) => setDebtForm({ ...debtForm, description: e.target.value })} placeholder="مثال: إطارين + تغيير زيت" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>المبلغ الإجمالي *</Label>
                <Input type="number" inputMode="decimal" value={debtForm.totalAmount} onChange={(e) => setDebtForm({ ...debtForm, totalAmount: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>تاريخ الاستحقاق</Label>
                <Input type="date" value={debtForm.dueDate} onChange={(e) => setDebtForm({ ...debtForm, dueDate: e.target.value })} />
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setNewDebtOpen(false)}>إلغاء</Button>
            <Button
              className="bg-amber-500 text-stone-950 hover:bg-amber-400"
              disabled={newDebtMut.isPending}
              onClick={() => {
                if (!(Number(debtForm.totalAmount) > 0)) return toast.error("أدخل المبلغ");
                newDebtMut.mutate({ customerId: id, description: debtForm.description, totalAmount: Number(debtForm.totalAmount), dueDate: debtForm.dueDate || null });
              }}
            >
              حفظ الدين
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

// ---------------- سجل الديون ----------------
function LedgerTab() {
  const [status, setStatus] = useState<"all" | "open" | "paid">("all");
  const utils = trpc.useUtils();
  const { data: debtsList, isLoading } = trpc.debts.list.useQuery({ status });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const invalidate = () => {
    utils.debts.list.invalidate();
    utils.customers.list.invalidate();
    utils.dashboard.stats.invalidate();
  };
  const deleteMut = trpc.debts.delete.useMutation({ onSuccess: () => { toast.success("تم حذف الدين"); invalidate(); }, onError: (e) => toast.error(e.message) });

  const totals = (debtsList ?? []).reduce((a, d) => a + d.remaining, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        {(["all", "open", "paid"] as const).map((s) => (
          <Button
            key={s}
            variant={status === s ? "default" : "outline"}
            className={status === s ? "bg-stone-900 text-white hover:bg-stone-700" : ""}
            onClick={() => setStatus(s)}
          >
            {s === "all" ? "الكل" : s === "open" ? "مفتوحة" : "مسددة"}
          </Button>
        ))}
        <span className="mr-auto text-sm font-bold text-red-600">المتبقي المعروض: {fmt(totals)} {cur}</span>
      </div>

      {isLoading ? (
        <PageLoading />
      ) : !debtsList?.length ? (
        <EmptyState title="لا توجد ديون" />
      ) : (
        <div className="space-y-2">
          {debtsList.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-xl border bg-white p-3">
              <div className="flex-1 leading-tight">
                <div className="text-sm font-black">
                  {d.customerName}
                  <Badge className={`mr-2 ${d.status === "paid" ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : "bg-red-100 text-red-700 hover:bg-red-100"}`}>
                    {d.status === "paid" ? "مسدد" : "مفتوح"}
                  </Badge>
                </div>
                <div className="text-xs text-stone-400">
                  {d.description || `دين #${d.id}`} — {fmtDateTime(d.createdAt)}
                </div>
              </div>
              <div className="text-left">
                <div className="font-black">{fmt(d.totalAmount)} {cur}</div>
                <div className="text-[11px] text-stone-500">متبقي <span className="font-black text-red-600">{fmt(d.remaining)}</span></div>
              </div>
              <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => deleteMut.mutate({ id: d.id })}>
                <Trash2 className="h-4 w-4 text-red-400" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
