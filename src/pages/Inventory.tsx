import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus, Search, Pencil, Trash2, FileSpreadsheet, FileText, AlertTriangle } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { PageLoading, ConfirmDialog, EmptyState } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { fmt, fmtDate, CATEGORIES } from "@/lib/format";
const loadExport = () => import("@/lib/export");
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

type Product = {
  id: number;
  name: string;
  category: string;
  manufacturer: string;
  model: string;
  purchasePrice: number;
  salePrice: number;
  quantity: number;
  minQuantity: number;
  createdAt: Date;
};

const emptyForm = {
  name: "",
  category: CATEGORIES[0],
  manufacturer: "",
  model: "",
  purchasePrice: "" as string | number,
  salePrice: "" as string | number,
  quantity: "" as string | number,
  minQuantity: 3,
};

export default function Inventory() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [lowOnly, setLowOnly] = useState(params.get("low") === "1");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);

  const utils = trpc.useUtils();
  const { data: products, isLoading } = trpc.products.list.useQuery({ search, category, lowStockOnly: lowOnly });
  const { data: settings } = trpc.settings.get.useQuery();

  const createMut = trpc.products.create.useMutation({
    onSuccess: () => {
      toast.success("تمت إضافة البضاعة");
      setDialogOpen(false);
      utils.products.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const updateMut = trpc.products.update.useMutation({
    onSuccess: () => {
      toast.success("تم تعديل البضاعة");
      setDialogOpen(false);
      utils.products.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const deleteMut = trpc.products.delete.useMutation({
    onSuccess: () => {
      toast.success("تم حذف البضاعة");
      utils.products.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };
  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      category: p.category,
      manufacturer: p.manufacturer,
      model: p.model,
      purchasePrice: p.purchasePrice,
      salePrice: p.salePrice,
      quantity: p.quantity,
      minQuantity: p.minQuantity,
    });
    setDialogOpen(true);
  };

  const submit = () => {
    if (!form.name.trim()) return toast.error("أدخل اسم البضاعة");
    const payload = {
      name: form.name.trim(),
      category: form.category,
      manufacturer: form.manufacturer,
      model: form.model,
      purchasePrice: Number(form.purchasePrice) || 0,
      salePrice: Number(form.salePrice) || 0,
      quantity: Number(form.quantity) || 0,
      minQuantity: Number(form.minQuantity) || 0,
    };
    if (editing) updateMut.mutate({ id: editing.id, ...payload });
    else createMut.mutate(payload);
  };

  const profit = useMemo(
    () => (Number(form.salePrice) || 0) - (Number(form.purchasePrice) || 0),
    [form.salePrice, form.purchasePrice],
  );

  const cur = settings?.currency ?? "ريال";

  return (
    <AppLayout>
      <div className="space-y-4">
        {/* أدوات التحكم */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-44 flex-1">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو الشركة أو الموديل..."
              className="h-11 pr-9"
            />
          </div>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-11 w-40">
              <SelectValue placeholder="التصنيف" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل التصنيفات</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 text-sm font-bold">
            <Switch checked={lowOnly} onCheckedChange={setLowOnly} />
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            منخفضة فقط
          </label>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => products && loadExport().then((m) => m.exportProductsExcel(products, settings?.shopName ?? ""))}
          >
            <FileSpreadsheet className="ml-2 h-4 w-4 text-emerald-600" /> Excel
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => products && loadExport().then((m) => m.exportProductsPDF(products, settings?.shopName ?? "", cur))}
          >
            <FileText className="ml-2 h-4 w-4 text-red-600" /> PDF
          </Button>
          <Button onClick={openAdd} className="h-11 bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
            <Plus className="ml-2 h-5 w-5" /> إضافة بضاعة
          </Button>
        </div>

        {/* جدول التسعير */}
        {isLoading ? (
          <PageLoading />
        ) : !products?.length ? (
          <EmptyState title="لا توجد بضائع مطابقة" hint="أضف أول قطعة للمخزون" action={
            <Button onClick={openAdd} className="mt-2 bg-amber-500 text-stone-950 hover:bg-amber-400">
              <Plus className="ml-2 h-4 w-4" /> إضافة بضاعة
            </Button>
          } />
        ) : (
          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
            {/* نسخة الجوال: بطاقات */}
            <div className="divide-y lg:hidden">
              {products.map((p) => (
                <div key={p.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="leading-tight">
                      <div className="font-black">{p.name}</div>
                      <div className="mt-0.5 text-xs text-stone-500">
                        {p.category}
                        {p.manufacturer ? ` — ${p.manufacturer}` : ""}
                        {p.model ? ` ${p.model}` : ""}
                      </div>
                    </div>
                    <Badge className={p.quantity <= p.minQuantity ? "bg-red-100 font-black text-red-700 hover:bg-red-100" : "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"}>
                      {p.quantity <= p.minQuantity ? `منخفض: ${p.quantity}` : `الكمية: ${p.quantity}`}
                    </Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-stone-50 p-2">
                      <div className="text-stone-400">شراء</div>
                      <div className="font-black">{fmt(p.purchasePrice)}</div>
                    </div>
                    <div className="rounded-lg bg-stone-50 p-2">
                      <div className="text-stone-400">بيع</div>
                      <div className="font-black">{fmt(p.salePrice)}</div>
                    </div>
                    <div className="rounded-lg bg-amber-50 p-2">
                      <div className="text-amber-600">الربح</div>
                      <div className="font-black text-amber-700">{fmt(p.salePrice - p.purchasePrice)}</div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[11px] text-stone-400">#{p.id} — أضيفت {fmtDate(p.createdAt)}</span>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEdit(p)}>
                        <Pencil className="h-4 w-4 text-stone-500" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(p)}>
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {/* نسخة سطح المكتب: جدول */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-stone-50 text-right text-xs text-stone-500">
                    <th className="px-4 py-3 font-bold">رقم القطعة</th>
                    <th className="px-4 py-3 font-bold">اسم البضاعة</th>
                    <th className="px-4 py-3 font-bold">التصنيف</th>
                    <th className="px-4 py-3 font-bold">الكمية المتوفرة</th>
                    <th className="px-4 py-3 font-bold">سعر الشراء</th>
                    <th className="px-4 py-3 font-bold">سعر البيع</th>
                    <th className="px-4 py-3 font-bold">الربح المتوقع</th>
                    <th className="px-4 py-3 font-bold">تاريخ الإضافة</th>
                    <th className="px-4 py-3 font-bold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-stone-50/60">
                      <td className="px-4 py-3 font-bold text-stone-400">#{p.id}</td>
                      <td className="px-4 py-3">
                        <div className="font-black">{p.name}</div>
                        <div className="text-xs text-stone-400">{[p.manufacturer, p.model].filter(Boolean).join(" — ")}</div>
                      </td>
                      <td className="px-4 py-3"><Badge variant="secondary">{p.category}</Badge></td>
                      <td className="px-4 py-3">
                        <span className={p.quantity <= p.minQuantity ? "font-black text-red-600" : "font-bold"}>
                          {p.quantity}
                        </span>
                        {p.quantity <= p.minQuantity && <AlertTriangle className="mr-1 inline h-4 w-4 text-red-500" />}
                      </td>
                      <td className="px-4 py-3">{fmt(p.purchasePrice)}</td>
                      <td className="px-4 py-3 font-bold">{fmt(p.salePrice)}</td>
                      <td className="px-4 py-3 font-black text-emerald-600">{fmt(p.salePrice - p.purchasePrice)}</td>
                      <td className="px-4 py-3 text-xs text-stone-500">{fmtDate(p.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEdit(p)}>
                            <Pencil className="h-4 w-4 text-stone-500" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(p)}>
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* نافذة إضافة/تعديل */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-right">{editing ? "تعديل بضاعة" : "إضافة بضاعة جديدة"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label>اسم القطعة *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: فلتر زيت تويوتا أصلي" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>التصنيف</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>الكمية الموجودة *</Label>
                <Input type="number" inputMode="numeric" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>الشركة المصنعة</Label>
                <Input value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} placeholder="مثال: Bosch" />
              </div>
              <div className="space-y-1.5">
                <Label>الموديل / الرقم</Label>
                <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="مثال: 0986AB1234" />
              </div>
              <div className="space-y-1.5">
                <Label>سعر الشراء *</Label>
                <Input type="number" inputMode="decimal" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>سعر البيع *</Label>
                <Input type="number" inputMode="decimal" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>حد التنبيه (الكمية الدنيا)</Label>
                <Input type="number" inputMode="numeric" value={form.minQuantity} onChange={(e) => setForm({ ...form, minQuantity: Number(e.target.value) })} />
              </div>
              <div className="flex items-end">
                <div className={`w-full rounded-xl px-4 py-2.5 text-center text-sm font-black ${profit >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  الربح المتوقع: {fmt(profit)} {cur}
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>إلغاء</Button>
            <Button onClick={submit} disabled={createMut.isPending || updateMut.isPending} className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
              {editing ? "حفظ التعديلات" : "إضافة للمخزون"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title={`حذف "${deleting?.name}"؟`}
        description="سيُحذف من المخزون نهائياً. الفواتير السابقة تحتفظ بسجلها."
        onConfirm={() => deleting && deleteMut.mutate({ id: deleting.id })}
      />
    </AppLayout>
  );
}
