import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
  Plus,
  Minus,
  Search,
  Trash2,
  Printer,
  FileText,
  Receipt,
  History,
  UserPlus,
  RotateCcw,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { PageLoading, ConfirmDialog } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { fmt, fmtDateTime } from "@/lib/format";
const loadExport = () => import("@/lib/export");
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

type CartItem = {
  kind: "product" | "service";
  id: number;
  name: string;
  price: number;
  qty: number;
  stock?: number;
};

export default function Sale() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "history" ? "history" : "new";
  const setTab = (t: string) => setParams(t === "new" ? {} : { tab: t });

  return (
    <AppLayout>
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="new" className="gap-2">
            <ShoppingCart className="h-4 w-4" /> فاتورة جديدة
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2">
            <History className="h-4 w-4" /> سجل الفواتير
          </TabsTrigger>
        </TabsList>
        {tab === "new" ? <NewSale /> : <SalesHistory />}
      </Tabs>
    </AppLayout>
  );
}

// ---------------- فاتورة جديدة ----------------
function NewSale() {
  const user = getSession();
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerId, setCustomerId] = useState<string>("none");
  const [paymentType, setPaymentType] = useState<"cash" | "debt">("cash");
  const [invoiceId, setInvoiceId] = useState<number | null>(null);
  const [quickCustomer, setQuickCustomer] = useState(false);
  const [qcName, setQcName] = useState("");
  const [qcPhone, setQcPhone] = useState("");

  const utils = trpc.useUtils();
  const { data: products } = trpc.products.list.useQuery({ search, category: "all", lowStockOnly: false });
  const { data: services } = trpc.services.list.useQuery();
  const { data: customers } = trpc.customers.list.useQuery({ search: "" });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const createCustomer = trpc.customers.create.useMutation({
    onSuccess: async (res) => {
      toast.success("تمت إضافة العميل");
      setQuickCustomer(false);
      setQcName(""); setQcPhone("");
      await utils.customers.list.invalidate();
      setCustomerId(String(res.id));
    },
    onError: (e) => toast.error(e.message),
  });

  const createSale = trpc.sales.create.useMutation({
    onSuccess: async (res) => {
      toast.success(`تم إصدار الفاتورة رقم ${res.id}`);
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setCustomerId("none");
      setPaymentType("cash");
      await Promise.all([
        utils.products.list.invalidate(),
        utils.dashboard.stats.invalidate(),
        utils.sales.list.invalidate(),
      ]);
      setInvoiceId(res.id);
    },
    onError: (e) => toast.error(e.message),
  });

  const filteredServices = useMemo(
    () => (services ?? []).filter((s) => s.active && (!search || s.name.includes(search))),
    [services, search],
  );

  const addProduct = (p: { id: number; name: string; salePrice: number; quantity: number }) => {
    if (p.quantity <= 0) return toast.error("نفدت الكمية من المخزون");
    setCart((prev) => {
      const found = prev.find((i) => i.kind === "product" && i.id === p.id);
      if (found) {
        if (found.qty + 1 > p.quantity) {
          toast.error(`المتاح من "${p.name}": ${p.quantity} فقط`);
          return prev;
        }
        return prev.map((i) => (i === found ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { kind: "product", id: p.id, name: p.name, price: p.salePrice, qty: 1, stock: p.quantity }];
    });
  };

  const addService = (s: { id: number; name: string; price: number }) => {
    setCart((prev) => {
      const found = prev.find((i) => i.kind === "service" && i.id === s.id);
      if (found) return prev.map((i) => (i === found ? { ...i, qty: i.qty + 1 } : i));
      return [...prev, { kind: "service", id: s.id, name: s.name, price: s.price, qty: 1 }];
    });
  };

  const changeQty = (idx: number, delta: number) => {
    setCart((prev) =>
      prev.map((i, j) => {
        if (j !== idx) return i;
        const qty = i.qty + delta;
        if (qty < 1) return i;
        if (i.kind === "product" && i.stock !== undefined && qty > i.stock) {
          toast.error(`المتاح: ${i.stock} فقط`);
          return i;
        }
        return { ...i, qty };
      }),
    );
  };

  const setPrice = (idx: number, price: number) => {
    setCart((prev) => prev.map((i, j) => (j === idx ? { ...i, price: Math.max(0, price) } : i)));
  };

  const total = cart.reduce((a, i) => a + i.price * i.qty, 0);

  const submit = () => {
    if (!cart.length) return toast.error("أضف قطعاً أو خدمات للفاتورة أولاً");
    if (paymentType === "debt" && customerId === "none") {
      return toast.error("البيع الآجل يتطلب اختيار العميل");
    }
    createSale.mutate({
      customerName,
      customerPhone,
      customerId: customerId === "none" ? undefined : Number(customerId),
      paymentType,
      userName: user?.name ?? "",
      items: cart.map((i) => ({
        ...(i.kind === "product" ? { productId: i.id } : { serviceId: i.id }),
        quantity: i.qty,
        unitPrice: i.price,
      })),
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      {/* اختيار الأصناف */}
      <div className="space-y-3 lg:col-span-3">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن قطعة أو خدمة..."
            className="h-12 pr-9"
          />
        </div>
        <div className="grid max-h-[52dvh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {(products ?? []).slice(0, 30).map((p) => (
            <button
              key={`p${p.id}`}
              onClick={() => addProduct(p)}
              disabled={p.quantity <= 0}
              className="flex items-center justify-between rounded-xl border bg-white p-3 text-right transition-colors hover:border-amber-400 hover:bg-amber-50 disabled:opacity-40"
            >
              <div className="leading-tight">
                <div className="text-sm font-black">{p.name}</div>
                <div className="text-[11px] text-stone-400">
                  {p.category} — متاح {p.quantity}
                </div>
              </div>
              <div className="text-left">
                <div className="text-sm font-black text-amber-700">{fmt(p.salePrice)}</div>
                <Plus className="mr-auto h-4 w-4 text-stone-400" />
              </div>
            </button>
          ))}
          {filteredServices.map((s) => (
            <button
              key={`s${s.id}`}
              onClick={() => addService(s)}
              className="flex items-center justify-between rounded-xl border border-dashed bg-stone-50 p-3 text-right transition-colors hover:border-amber-400 hover:bg-amber-50"
            >
              <div className="leading-tight">
                <div className="flex items-center gap-1.5 text-sm font-black">
                  <Wrench className="h-3.5 w-3.5 text-amber-600" /> {s.name}
                </div>
                <div className="text-[11px] text-stone-400">خدمة</div>
              </div>
              <div className="text-left">
                <div className="text-sm font-black text-amber-700">{fmt(s.price)}</div>
                <Plus className="mr-auto h-4 w-4 text-stone-400" />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* السلة والفاتورة */}
      <div className="lg:col-span-2">
        <div className="sticky top-20 rounded-2xl border bg-white shadow-sm">
          <div className="flex items-center justify-between border-b p-4">
            <h2 className="flex items-center gap-2 font-black">
              <ShoppingCart className="h-5 w-5 text-amber-600" /> الفاتورة الحالية
            </h2>
            {cart.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setCart([])}>
                <RotateCcw className="ml-1 h-4 w-4" /> تفريغ
              </Button>
            )}
          </div>

          <div className="max-h-56 divide-y overflow-y-auto">
            {cart.length === 0 && (
              <p className="py-8 text-center text-sm text-stone-400">
                الفاتورة فارغة — اضغط على القطع أو الخدمات لإضافتها
              </p>
            )}
            {cart.map((i, idx) => (
              <div key={`${i.kind}${i.id}`} className="flex items-center gap-2 p-3">
                <div className="flex-1 leading-tight">
                  <div className="text-sm font-bold">{i.name}</div>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={i.price}
                    onChange={(e) => setPrice(idx, Number(e.target.value))}
                    className="mt-1 h-8 w-24 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => changeQty(idx, 1)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                  <span className="w-7 text-center font-black">{i.qty}</span>
                  <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => changeQty(idx, -1)}>
                    <Minus className="h-4 w-4" />
                  </Button>
                </div>
                <div className="w-20 text-left font-black">{fmt(i.price * i.qty)}</div>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setCart((p) => p.filter((_, j) => j !== idx))}>
                  <Trash2 className="h-4 w-4 text-red-400" />
                </Button>
              </div>
            ))}
          </div>

          <div className="space-y-3 border-t bg-stone-50/60 p-4">
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="اسم العميل (اختياري)" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              <Input placeholder="هاتف العميل" inputMode="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger className="h-10 flex-1">
                  <SelectValue placeholder="عميل مسجل (للبيع الآجل)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— بدون عميل مسجل —</SelectItem>
                  {(customers ?? []).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}{c.phone ? ` (${c.phone})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="icon" variant="outline" className="h-10 w-10 shrink-0" onClick={() => setQuickCustomer(true)} aria-label="إضافة عميل جديد">
                <UserPlus className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setPaymentType("cash")}
                className={`h-11 rounded-xl border-2 font-black transition-colors ${paymentType === "cash" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-stone-200 text-stone-500"}`}
              >
                نقداً
              </button>
              <button
                onClick={() => setPaymentType("debt")}
                className={`h-11 rounded-xl border-2 font-black transition-colors ${paymentType === "debt" ? "border-red-400 bg-red-50 text-red-700" : "border-stone-200 text-stone-500"}`}
              >
                بالدين (آجل)
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#1C1917] p-4 text-white">
              <span className="font-bold">الإجمالي</span>
              <span className="text-xl font-black text-amber-400">{fmt(total)} {cur}</span>
            </div>
            <Button
              onClick={submit}
              disabled={createSale.isPending || !cart.length}
              className="h-12 w-full bg-amber-500 text-base font-black text-stone-950 hover:bg-amber-400"
            >
              {createSale.isPending ? "جارٍ الحفظ..." : "إصدار الفاتورة"}
            </Button>
          </div>
        </div>
      </div>

      {/* إضافة عميل سريع */}
      <Dialog open={quickCustomer} onOpenChange={setQuickCustomer}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">إضافة عميل جديد</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1.5">
              <Label>اسم العميل *</Label>
              <Input value={qcName} onChange={(e) => setQcName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>رقم الهاتف</Label>
              <Input value={qcPhone} onChange={(e) => setQcPhone(e.target.value)} inputMode="tel" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setQuickCustomer(false)}>إلغاء</Button>
            <Button
              className="bg-amber-500 text-stone-950 hover:bg-amber-400"
              disabled={createCustomer.isPending}
              onClick={() => {
                if (!qcName.trim()) return toast.error("أدخل اسم العميل");
                createCustomer.mutate({ name: qcName.trim(), phone: qcPhone, notes: "" });
              }}
            >
              حفظ العميل
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {invoiceId !== null && (
        <InvoiceDialog id={invoiceId} onClose={() => setInvoiceId(null)} />
      )}
    </div>
  );
}

// ---------------- عرض الفاتورة ----------------
export function InvoiceDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: sale, isLoading } = trpc.sales.get.useQuery({ id });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  if (isLoading || !sale) {
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">فاتورة</DialogTitle>
          </DialogHeader>
          <PageLoading />
        </DialogContent>
      </Dialog>
    );
  }

  const share = async () => {
    const text = [
      settings?.shopName ?? "ابن عمر لخدمات السيارات",
      `فاتورة رقم ${sale.id} — ${fmtDateTime(sale.createdAt)}`,
      ...sale.items.map((i, x) => `${x + 1}. ${i.itemName} × ${i.quantity} = ${fmt(i.total)}`),
      `الإجمالي: ${fmt(sale.total)} ${cur} (${sale.paymentType === "debt" ? "آجل" : "نقداً"})`,
    ].join("\n");
    if (navigator.share) {
      try {
        await navigator.share({ title: `فاتورة ${sale.id}`, text });
        return;
      } catch {
        /* user cancelled */
      }
    }
    await navigator.clipboard.writeText(text);
    toast.success("تم نسخ الفاتورة للمشاركة");
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-right">فاتورة رقم {sale.id}</DialogTitle>
        </DialogHeader>
        <div className="print-area rounded-xl border p-4">
          <div className="text-center">
            <div className="text-lg font-black">{settings?.shopName}</div>
            <div className="text-xs text-stone-500">{settings?.address}</div>
            <div className="text-xs text-stone-500">هاتف: {settings?.phone}</div>
          </div>
          <div className="my-3 border-t border-dashed" />
          <div className="flex justify-between text-xs text-stone-500">
            <span>{fmtDateTime(sale.createdAt)}</span>
            <span>#{sale.id}</span>
          </div>
          {sale.customerName && (
            <div className="mt-1 text-sm font-bold">العميل: {sale.customerName} {sale.customerPhone}</div>
          )}
          <div className="mt-3 space-y-1.5">
            {sale.items.map((i, x) => (
              <div key={i.id} className="flex justify-between text-sm">
                <span>{x + 1}. {i.itemName} × {i.quantity}</span>
                <span className="font-bold">{fmt(i.total)}</span>
              </div>
            ))}
          </div>
          <div className="my-3 border-t border-dashed" />
          <div className="flex items-center justify-between">
            <span className="font-black">الإجمالي</span>
            <span className="text-lg font-black text-amber-700">{fmt(sale.total)} {cur}</span>
          </div>
          <div className="mt-1 text-xs text-stone-500">
            طريقة الدفع: {sale.paymentType === "debt" ? "آجل — أُضيف لديون العميل" : "نقداً"}
          </div>
          <p className="mt-3 text-center text-xs text-stone-400">شكراً لتعاملكم معنا</p>
        </div>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="ml-2 h-4 w-4" /> طباعة
          </Button>
          <Button variant="outline" onClick={share}>مشاركة</Button>
          <Button
            variant="outline"
            onClick={() => loadExport().then((m) => m.saleInvoicePDF(sale as any, {
              shopName: settings?.shopName ?? "",
              phone: settings?.phone ?? "",
              address: settings?.address ?? "",
              currency: cur,
            }))}
          >
            <FileText className="ml-2 h-4 w-4 text-red-600" /> PDF
          </Button>
          <Button onClick={onClose} className="bg-stone-900 text-white hover:bg-stone-700">إغلاق</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- سجل الفواتير ----------------
function SalesHistory() {
  const user = getSession();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [invoiceId, setInvoiceId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const utils = trpc.useUtils();
  const { data: salesList, isLoading } = trpc.sales.list.useQuery({ from: from || undefined, to: to || undefined });
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const deleteMut = trpc.sales.delete.useMutation({
    onSuccess: async () => {
      toast.success("تم حذف الفاتورة وإرجاع الكميات للمخزون");
      await Promise.all([utils.sales.list.invalidate(), utils.products.list.invalidate(), utils.dashboard.stats.invalidate()]);
    },
    onError: (e) => toast.error(e.message),
  });

  const totals = useMemo(() => {
    const t = (salesList ?? []).reduce((a, s) => a + s.total, 0);
    const p = (salesList ?? []).reduce((a, s) => a + s.profit, 0);
    return { total: t, profit: p };
  }, [salesList]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 w-40" />
        <span className="text-sm font-bold text-stone-400">إلى</span>
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 w-40" />
        {(from || to) && (
          <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); }}>مسح التاريخ</Button>
        )}
        <div className="mr-auto flex items-center gap-3 text-sm font-bold">
          <span className="text-stone-500">المجموع: <span className="text-stone-900">{fmt(totals.total)} {cur}</span></span>
          <span className="text-emerald-600">الربح: {fmt(totals.profit)}</span>
        </div>
      </div>

      {isLoading ? (
        <PageLoading />
      ) : !salesList?.length ? (
        <p className="py-12 text-center text-sm text-stone-400">لا توجد فواتير في هذه الفترة</p>
      ) : (
        <div className="space-y-2">
          {salesList.map((s) => (
            <div key={s.id} className="flex items-center gap-3 rounded-xl border bg-white p-3">
              <button onClick={() => setInvoiceId(s.id)} className="flex flex-1 items-center gap-3 text-right">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100">
                  <Receipt className="h-5 w-5 text-stone-500" />
                </div>
                <div className="flex-1 leading-tight">
                  <div className="text-sm font-black">
                    فاتورة #{s.id} — {s.customerName || "عميل نقدي"}
                    <Badge className={`mr-2 ${s.paymentType === "debt" ? "bg-red-100 text-red-700 hover:bg-red-100" : "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"}`}>
                      {s.paymentType === "debt" ? "آجل" : "نقداً"}
                    </Badge>
                  </div>
                  <div className="text-xs text-stone-400">
                    {fmtDateTime(s.createdAt)} — {s.items.length} صنف
                  </div>
                </div>
                <div className="text-left">
                  <div className="font-black">{fmt(s.total)} {cur}</div>
                  <div className="text-[11px] text-emerald-600">ربح {fmt(s.profit)}</div>
                </div>
              </button>
              {user?.role === "admin" && (
                <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(s.id)}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {invoiceId !== null && <InvoiceDialog id={invoiceId} onClose={() => setInvoiceId(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={`حذف الفاتورة #${deleting}؟`}
        description="ستُرجع الكميات للمخزون وتُحذف أي ديون مرتبطة بها."
        onConfirm={() => deleting !== null && deleteMut.mutate({ id: deleting, userName: user?.name ?? "" })}
      />
    </div>
  );
}
