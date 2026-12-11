import { useState } from "react";
import { Plus, Pencil, Trash2, Wrench } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { PageLoading, ConfirmDialog, EmptyState } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { fmt } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

type Service = {
  id: number;
  name: string;
  description: string;
  price: number;
  active: boolean;
};

const emptyForm = { name: "", description: "", price: "" as string | number, active: true };

export default function Services() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState<Service | null>(null);
  const [form, setForm] = useState(emptyForm);

  const utils = trpc.useUtils();
  const { data: services, isLoading } = trpc.services.list.useQuery();
  const { data: settings } = trpc.settings.get.useQuery();
  const cur = settings?.currency ?? "ريال";

  const invalidate = () => utils.services.list.invalidate();
  const createMut = trpc.services.create.useMutation({ onSuccess: () => { toast.success("تمت إضافة الخدمة"); setDialogOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const updateMut = trpc.services.update.useMutation({ onSuccess: () => { toast.success("تم تعديل الخدمة"); setDialogOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const deleteMut = trpc.services.delete.useMutation({ onSuccess: () => { toast.success("تم حذف الخدمة"); invalidate(); }, onError: (e) => toast.error(e.message) });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };
  const openEdit = (s: Service) => {
    setEditing(s);
    setForm({ name: s.name, description: s.description, price: s.price, active: s.active });
    setDialogOpen(true);
  };
  const submit = () => {
    if (!form.name.trim()) return toast.error("أدخل اسم الخدمة");
    const payload = { name: form.name.trim(), description: form.description, price: Number(form.price) || 0 };
    if (editing) updateMut.mutate({ id: editing.id, ...payload, active: form.active });
    else createMut.mutate(payload);
  };

  return (
    <AppLayout>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-stone-500">
            خدمات المحل وأسعارها — تظهر تلقائياً في شاشة البيع
          </p>
          <Button onClick={openAdd} className="h-11 bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
            <Plus className="ml-2 h-5 w-5" /> إضافة خدمة
          </Button>
        </div>

        {isLoading ? (
          <PageLoading />
        ) : !services?.length ? (
          <EmptyState title="لا توجد خدمات" hint="أضف خدمات محلك هنا" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {services.map((s) => (
              <div key={s.id} className="stat-card flex flex-col">
                <div className="mb-2 flex items-start justify-between">
                  <div className="inline-flex rounded-xl bg-amber-50 p-2 text-amber-600">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <Badge variant={s.active ? "default" : "secondary"} className={s.active ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : ""}>
                    {s.active ? "فعّالة" : "موقفة"}
                  </Badge>
                </div>
                <div className="text-lg font-black">{s.name}</div>
                <p className="mt-1 flex-1 text-sm text-stone-500">{s.description || "—"}</p>
                <div className="mt-3 flex items-center justify-between border-t pt-3">
                  <div className="font-black text-amber-700">{fmt(s.price)} {cur}</div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEdit(s)}>
                      <Pencil className="h-4 w-4 text-stone-500" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(s)}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">{editing ? "تعديل خدمة" : "إضافة خدمة جديدة"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label>اسم الخدمة *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: ترصيص الإطارات" />
            </div>
            <div className="space-y-1.5">
              <Label>الوصف</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="وصف مختصر للخدمة..." />
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="space-y-1.5">
                <Label>السعر *</Label>
                <Input type="number" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </div>
              {editing && (
                <label className="flex h-10 cursor-pointer items-center gap-2 text-sm font-bold">
                  <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
                  خدمة فعّالة
                </label>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>إلغاء</Button>
            <Button onClick={submit} disabled={createMut.isPending || updateMut.isPending} className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
              {editing ? "حفظ التعديلات" : "إضافة الخدمة"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title={`حذف خدمة "${deleting?.name}"؟`}
        onConfirm={() => deleting && deleteMut.mutate({ id: deleting.id })}
      />
    </AppLayout>
  );
}
