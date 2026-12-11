import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Truck,
  Receipt,
  Banknote,
  FileText,
  Printer,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { PageLoading, ConfirmDialog, EmptyState } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { fmt, fmtDate, fmtDateTime } from "@/lib/format";
const loadExport = () => import("@/lib/export");
import { getSession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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

type SupplierRow = { id: number; name: string; phone: string; company: string; notes: string; due: number };

export default function Purchases() {
  const [tab, setTab] = useState("invoices");
  return (
    <AppLayout>
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="invoices" className="gap-2">
            <Receipt className="h-4 w-4" /> فواتير الشراء
          </TabsTrigger>
          <TabsTrigger value="suppliers" className="gap-2">
            <Truck className="h-4 w-4" /> الموردون
          </TabsTrigger>
        </TabsList>
        {tab === "invoices" ? <InvoicesTab /> : <SuppliersTab />}
      </Tabs>
    </AppLayout>
  );
}

// ---------------- فواتير الشراء ----------------
type PurchaseItemForm = { productId: number | null; itemName: string; quantity: number; unitPrice: number };

function InvoicesTab() {
  const user = getSession();
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [newOpen, setNewOpen] = useState(false);
  const [viewId, setViewId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const utils = trpc.useUtils();
  const { data: invoices, isLoading } = trpc.purchases.list.useQuery({
    supplierId: supplierFilter === "all" ? undefined : Number(supplierFilter),
  });
  const { data: suppliers } = trpc.suppliers.list.useQuery({ search: "" });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const deleteMut = trpc.purchases.delete.useMutation({
    onSuccess: async () => {
      toast.success("تم حذف الفاتورة وعكس أثرها على المخزون");
      await Promise.all([utils.purchases.list.invalidate(), utils.products.list.invalidate(), utils.dashboard.stats.invalidate()]);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={supplierFilter} onValueChange={setSupplierFilter}>
          <SelectTrigger className="h-11 w-48">
            <SelectValue placeholder="كل الموردين" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الموردين</SelectItem>
            {(suppliers ?? []).map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={() => setNewOpen(true)} className="h-11 bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
          <Plus className="ml-2 h-5 w-5" /> فاتورة شراء جديدة
        </Button>
      </div>

      {isLoading ? (
        <PageLoading />
      ) : !invoices?.length ? (
        <EmptyState title="لا توجد فواتير شراء" hint="عند إضافة فاتورة شراء يتحدث المخزون تلقائياً" />
      ) : (
        <div className="space-y-2">
          {invoices.map((inv) => (
            <div key={inv.id} className="flex items-center gap-3 rounded-xl border bg-white p-3">
              <button onClick={() => setViewId(inv.id)} className="flex flex-1 items-center gap-3 text-right">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100">
                  <Truck className="h-5 w-5 text-stone-500" />
                </div>
                <div className="flex-1 leading-tight">
                  <div className="text-sm font-black">
                    فاتورة شراء #{inv.id} — {inv.supplierName}
                    <Badge className={`mr-2 ${inv.remaining > 0 ? "bg-red-100 text-red-700 hover:bg-red-100" : "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"}`}>
                      {inv.remaining > 0 ? "آجلة" : "نقدية"}
                    </Badge>
                  </div>
                  <div className="text-xs text-stone-400">
                    {fmtDateTime(inv.createdAt)} — {inv.items.length} صنف — {inv.userName}
                  </div>
                </div>
                <div className="text-left">
                  <div className="font-black">{fmt(inv.total)} {cur}</div>
                  {inv.remaining > 0 && <div className="text-[11px] text-red-600">متبقي {fmt(inv.remaining)}</div>}
                </div>
              </button>
              {user?.role === "admin" && (
                <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(inv.id)}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <NewPurchaseDialog open={newOpen} onOpenChange={setNewOpen} />
      {viewId !== null && <PurchaseViewDialog id={viewId} onClose={() => setViewId(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={`حذف فاتورة الشراء #${deleting}؟`}
        description="سيتم خصم الكميات المعادة من المخزون (دون أن تقل عن صفر)."
        onConfirm={() => deleting !== null && deleteMut.mutate({ id: deleting, userName: user?.name ?? "" })}
      />
    </div>
  );
}

function NewPurchaseDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const user = getSession();
  const [supplierId, setSupplierId] = useState("none");
  const [paymentType, setPaymentType] = useState<"cash" | "debt">("cash");
  const [paidAmount, setPaidAmount] = useState("");
  const [updatePrices, setUpdatePrices] = useState(true);
  const [productPick, setProductPick] = useState("none");
  const [items, setItems] = useState<PurchaseItemForm[]>([]);
  const [freeName, setFreeName] = useState("");
  const [freePrice, setFreePrice] = useState("");

  const utils = trpc.useUtils();
  const { data: suppliers } = trpc.suppliers.list.useQuery({ search: "" });
  const { data: products } = trpc.products.list.useQuery({ search: "", category: "all", lowStockOnly: false });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const createMut = trpc.purchases.create.useMutation({
    onSuccess: async () => {
      toast.success("تم حفظ فاتورة الشراء وتحديث المخزون");
      setItems([]);
      setSupplierId("none");
      setPaidAmount("");
      onOpenChange(false);
      await Promise.all([utils.purchases.list.invalidate(), utils.products.list.invalidate(), utils.dashboard.stats.invalidate()]);
    },
    onError: (e) => toast.error(e.message),
  });

  const total = items.reduce((a, i) => a + i.unitPrice * i.quantity, 0);

  const addProduct = (id: number) => {
    const p = (products ?? []).find((x) => x.id === id);
    if (!p) return;
    setItems((prev) => {
      const found = prev.find((i) => i.productId === id);
      if (found) return prev.map((i) => (i.productId === id ? { ...i, quantity: i.quantity + 1 } : i));
      return [...prev, { productId: id, itemName: p.name, quantity: 1, unitPrice: p.purchasePrice }];
    });
    setProductPick("none");
  };

  const addFreeItem = () => {
    if (!freeName.trim()) return toast.error("أدخل اسم الصنف");
    setItems((prev) => [...prev, { productId: null, itemName: freeName.trim(), quantity: 1, unitPrice: Number(freePrice) || 0 }]);
    setFreeName("");
    setFreePrice("");
  };

  const submit = () => {
    if (supplierId === "none") return toast.error("اختر المورد");
    if (!items.length) return toast.error("أضف أصنافاً للفاتورة");
    createMut.mutate({
      supplierId: Number(supplierId),
      paymentType,
      paidAmount: paymentType === "debt" ? Number(paidAmount) || 0 : total,
      updatePrices,
      userName: user?.name ?? "",
      items: items.map((i) => ({ productId: i.productId ?? undefined, itemName: i.itemName, quantity: i.quantity, unitPrice: i.unitPrice })),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-right">فاتورة شراء جديدة</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>المورد *</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger><SelectValue placeholder="اختر المورد" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— اختر —</SelectItem>
                  {(suppliers ?? []).map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name}{s.company ? ` (${s.company})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>طريقة الدفع</Label>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setPaymentType("cash")} className={`h-10 rounded-lg border-2 text-sm font-black ${paymentType === "cash" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-stone-200 text-stone-500"}`}>نقداً</button>
                <button onClick={() => setPaymentType("debt")} className={`h-10 rounded-lg border-2 text-sm font-black ${paymentType === "debt" ? "border-red-400 bg-red-50 text-red-700" : "border-stone-200 text-stone-500"}`}>آجل</button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>إضافة صنف من المخزون</Label>
            <Select value={productPick} onValueChange={(v) => { setProductPick(v); if (v !== "none") addProduct(Number(v)); }}>
              <SelectTrigger><SelectValue placeholder="اختر القطعة..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">اختر القطعة...</SelectItem>
                {(products ?? []).map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>{p.name} — {fmt(p.purchasePrice)} {cur}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label>صنف غير مسجل (اسم فقط)</Label>
              <Input value={freeName} onChange={(e) => setFreeName(e.target.value)} placeholder="اسم الصنف" />
            </div>
            <div className="w-28 space-y-1.5">
              <Label>سعر الوحدة</Label>
              <Input type="number" inputMode="decimal" value={freePrice} onChange={(e) => setFreePrice(e.target.value)} />
            </div>
            <Button variant="outline" className="h-10" onClick={addFreeItem}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {items.length > 0 && (
            <div className="divide-y rounded-xl border">
              {items.map((i, idx) => (
                <div key={idx} className="flex items-center gap-2 p-2.5 text-sm">
                  <div className="flex-1 font-bold">{i.itemName}</div>
                  <Input
                    type="number" inputMode="numeric"
                    className="h-8 w-16 text-center"
                    value={i.quantity}
                    onChange={(e) => setItems((p) => p.map((x, j) => (j === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x)))}
                  />
                  <span className="text-xs text-stone-400">×</span>
                  <Input
                    type="number" inputMode="decimal"
                    className="h-8 w-20"
                    value={i.unitPrice}
                    onChange={(e) => setItems((p) => p.map((x, j) => (j === idx ? { ...x, unitPrice: Number(e.target.value) || 0 } : x)))}
                  />
                  <span className="w-20 text-left font-black">{fmt(i.unitPrice * i.quantity)}</span>
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setItems((p) => p.filter((_, j) => j !== idx))}>
                    <Trash2 className="h-4 w-4 text-red-400" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {paymentType === "debt" && (
            <div className="space-y-1.5">
              <Label>المبلغ المدفوع الآن (اتركه صفراً إن لم يُدفع شيء)</Label>
              <Input type="number" inputMode="decimal" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
            </div>
          )}
          <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
            <Switch checked={updatePrices} onCheckedChange={setUpdatePrices} />
            تحديث أسعار الشراء في المخزون بهذه الأسعار
          </label>

          <div className="flex items-center justify-between rounded-xl bg-[#1C1917] p-4 text-white">
            <span className="font-bold">إجمالي الفاتورة</span>
            <span className="text-xl font-black text-amber-400">{fmt(total)} {cur}</span>
          </div>
          {paymentType === "debt" && (
            <div className="text-sm font-bold text-red-600">
              المستحق للمورد من هذه الفاتورة: {fmt(Math.max(0, total - (Number(paidAmount) || 0)))} {cur}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>إلغاء</Button>
          <Button onClick={submit} disabled={createMut.isPending} className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
            {createMut.isPending ? "جارٍ الحفظ..." : "حفظ الفاتورة وتحديث المخزون"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PurchaseViewDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const user = getSession();
  const utils = trpc.useUtils();
  const { data: invoices } = trpc.purchases.list.useQuery({});
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";
  const inv = invoices?.find((i) => i.id === id);
  const [payAmount, setPayAmount] = useState("");
  const [payOpen, setPayOpen] = useState(false);

  const payMut = trpc.purchases.pay.useMutation({
    onSuccess: async () => {
      toast.success("تم تسجيل السداد");
      setPayOpen(false);
      setPayAmount("");
      await Promise.all([utils.purchases.list.invalidate(), utils.dashboard.stats.invalidate()]);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-right">فاتورة شراء #{id}</DialogTitle>
        </DialogHeader>
        {!inv ? (
          <PageLoading />
        ) : (
          <div className="space-y-3">
            <div className="text-sm text-stone-500">
              {inv.supplierName} — {fmtDateTime(inv.createdAt)}
            </div>
            <div className="divide-y rounded-xl border">
              {inv.items.map((i) => (
                <div key={i.id} className="flex justify-between p-3 text-sm">
                  <span className="font-bold">{i.itemName} × {i.quantity}</span>
                  <span className="font-black">{fmt(i.total)} {cur}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-stone-50 p-2">
                <div className="text-stone-400">الإجمالي</div>
                <div className="font-black">{fmt(inv.total)}</div>
              </div>
              <div className="rounded-lg bg-emerald-50 p-2">
                <div className="text-emerald-600">المدفوع</div>
                <div className="font-black text-emerald-700">{fmt(inv.paidAmount)}</div>
              </div>
              <div className="rounded-lg bg-red-50 p-2">
                <div className="text-red-600">المتبقي</div>
                <div className="font-black text-red-700">{fmt(inv.remaining)}</div>
              </div>
            </div>
            {inv.remaining > 0 && (
              <Button className="w-full bg-emerald-600 text-white hover:bg-emerald-500" onClick={() => setPayOpen(true)}>
                <Banknote className="ml-2 h-4 w-4" /> تسجيل سداد للمورد
              </Button>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>إغلاق</Button>
        </DialogFooter>
      </DialogContent>
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">سداد للمورد</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5 py-2">
            <Label>المبلغ *</Label>
            <Input type="number" inputMode="decimal" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPayOpen(false)}>إلغاء</Button>
            <Button className="bg-emerald-600 text-white hover:bg-emerald-500" onClick={() => payMut.mutate({ id, amount: Number(payAmount) || 0, userName: user?.name ?? "" })}>
              تأكيد
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

// ---------------- الموردون ----------------
function SuppliersTab() {
  const [search, setSearch] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRow | null>(null);
  const [deleting, setDeleting] = useState<SupplierRow | null>(null);
  const [statementId, setStatementId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", company: "", notes: "" });

  const utils = trpc.useUtils();
  const { data: suppliers, isLoading } = trpc.suppliers.list.useQuery({ search });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const invalidate = () => {
    utils.suppliers.list.invalidate();
    utils.dashboard.stats.invalidate();
  };
  const createMut = trpc.suppliers.create.useMutation({ onSuccess: () => { toast.success("تمت إضافة المورد"); setEditOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const updateMut = trpc.suppliers.update.useMutation({ onSuccess: () => { toast.success("تم تعديل المورد"); setEditOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const deleteMut = trpc.suppliers.delete.useMutation({ onSuccess: () => { toast.success("تم حذف المورد"); invalidate(); }, onError: (e) => toast.error(e.message) });

  const openAdd = () => { setEditing(null); setForm({ name: "", phone: "", company: "", notes: "" }); setEditOpen(true); };
  const openEdit = (s: SupplierRow) => { setEditing(s); setForm({ name: s.name, phone: s.phone, company: s.company, notes: s.notes }); setEditOpen(true); };

  const totalDue = (suppliers ?? []).reduce((a, s) => a + s.due, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو الشركة..." className="h-11 pr-9" />
        </div>
        <Button onClick={openAdd} className="h-11 bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
          <Plus className="ml-2 h-5 w-5" /> إضافة مورد
        </Button>
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-[#1C1917] p-4 text-white">
        <span className="font-bold">إجمالي المستحقات للموردين</span>
        <span className="text-xl font-black text-amber-400">{fmt(totalDue)} {cur}</span>
      </div>

      {isLoading ? (
        <PageLoading />
      ) : !suppliers?.length ? (
        <EmptyState title="لا يوجد موردون" hint="أضف موردي البضائع هنا" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {suppliers.map((s) => (
            <div key={s.id} className="stat-card">
              <div className="flex items-start justify-between">
                <div className="flex-1 leading-tight">
                  <div className="font-black">{s.name}</div>
                  <div className="text-xs text-stone-400">{s.company || "—"} {s.phone ? `— ${s.phone}` : ""}</div>
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEdit(s)}>
                    <Pencil className="h-4 w-4 text-stone-500" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(s)}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
              <button
                onClick={() => setStatementId(s.id)}
                className={`mt-3 flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-sm font-black ${s.due > 0 ? "bg-orange-50 text-orange-700" : "bg-emerald-50 text-emerald-700"}`}
              >
                <span>كشف حساب المورد</span>
                <span>{s.due > 0 ? `مستحق ${fmt(s.due)} ${cur}` : "لا مستحقات"}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">{editing ? "تعديل مورد" : "إضافة مورد جديد"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1.5"><Label>اسم المورد *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>رقم الهاتف</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" /></div>
            <div className="space-y-1.5"><Label>الشركة</Label><Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>ملاحظات</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>إلغاء</Button>
            <Button
              className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400"
              disabled={createMut.isPending || updateMut.isPending}
              onClick={() => {
                if (!form.name.trim()) return toast.error("أدخل اسم المورد");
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
        title={`حذف المورد "${deleting?.name}"؟`}
        description="لا يمكن حذف مورد لديه فواتير."
        onConfirm={() => deleting && deleteMut.mutate({ id: deleting.id })}
      />

      {statementId !== null && <SupplierStatementDialog id={statementId} onClose={() => setStatementId(null)} />}
    </div>
  );
}

function SupplierStatementDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, isLoading } = trpc.suppliers.statement.useQuery({ id });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-right">كشف حساب مورد</DialogTitle>
        </DialogHeader>
        {isLoading || !data ? (
          <PageLoading />
        ) : (
          <div className="print-area space-y-3">
            <div className="rounded-xl bg-stone-50 p-3">
              <div className="font-black">{data.supplier.name}</div>
              <div className="text-xs text-stone-500">
                {data.supplier.company || "—"} {data.supplier.phone ? `— ${data.supplier.phone}` : ""}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-stone-50 p-2"><div className="text-stone-400">إجمالي المشتريات</div><div className="font-black">{fmt(data.total)}</div></div>
              <div className="rounded-lg bg-emerald-50 p-2"><div className="text-emerald-600">المدفوع</div><div className="font-black text-emerald-700">{fmt(data.paid)}</div></div>
              <div className="rounded-lg bg-red-50 p-2"><div className="text-red-600">المتبقي</div><div className="font-black text-red-700">{fmt(data.remaining)}</div></div>
            </div>
            <h3 className="font-black">الفواتير</h3>
            {data.purchases.length === 0 && <p className="text-sm text-stone-400">لا توجد مشتريات</p>}
            <div className="space-y-2">
              {data.purchases.map((p) => (
                <div key={p.id} className="rounded-lg border p-2.5 text-sm">
                  <div className="flex justify-between font-bold">
                    <span>فاتورة #{p.id} — {fmtDate(p.createdAt)}</span>
                    <span>{fmt(p.total)} {cur}</span>
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    مدفوع {fmt(p.paidAmount)} — متبقي <span className="font-black text-red-600">{fmt(Math.max(0, p.total - p.paidAmount))}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-stone-400">
                    {p.items.map((i) => `${i.itemName} ×${i.quantity}`).join("، ")}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="ml-2 h-4 w-4" /> طباعة
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  loadExport().then((m) => m.statementPDF(
                    "كشف حساب مورد",
                    [
                      { label: "إجمالي المشتريات", value: `${fmt(data.total)} ${cur}` },
                      { label: "إجمالي المدفوع", value: `${fmt(data.paid)} ${cur}` },
                      { label: "المبلغ المتبقي", value: `${fmt(data.remaining)} ${cur}` },
                      ...data.purchases.map((p) => ({
                        label: `فاتورة #${p.id} — ${fmtDate(p.createdAt)}`,
                        value: `${fmt(p.total)} / مدفوع ${fmt(p.paidAmount)}`,
                      })),
                    ],
                    settings?.shopName ?? "",
                    data.supplier.name,
                    data.supplier.phone,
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
    </Dialog>
  );
}
