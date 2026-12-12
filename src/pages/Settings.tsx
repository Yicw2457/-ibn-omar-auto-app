import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Save, Download, Upload, Plus, Pencil, Trash2, Store, ShieldCheck } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { PageLoading, ConfirmDialog } from "@/components/ui-shared";
import { trpc } from "@/providers/trpc";
import { getSession, clearSession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

declare global {
  interface Window {
    IbnOmarAndroid?: {
      saveBackup: (filename: string, contents: string) => boolean;
    };
  }
}

export default function Settings() {
  const user = getSession();
  const navigate = useNavigate();

  if (user?.role !== "admin") {
    return (
      <AppLayout>
        <Card>
          <CardContent className="py-12 text-center">
            <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-stone-300" />
            <p className="font-bold text-stone-500">هذه الصفحة للمدير فقط</p>
            <Button className="mt-4" variant="outline" onClick={() => navigate("/")}>العودة للرئيسية</Button>
          </CardContent>
        </Card>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="grid gap-4 lg:grid-cols-2">
        <ShopInfoCard />
        <BackupCard />
        <UsersCard />
      </div>
    </AppLayout>
  );
}

function ShopInfoCard() {
  const { data: settings, isLoading } = trpc.settings.get.useQuery();
  const utils = trpc.useUtils();
  const [form, setForm] = useState<{
    shopName: string;
    shopNameEn: string;
    phone: string;
    address: string;
    currency: string;
  } | null>(null);

  const updateMut = trpc.settings.update.useMutation({
    onSuccess: async () => {
      toast.success("تم حفظ بيانات المحل");
      await utils.settings.get.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <PageLoading />;
  const f = form ?? {
    shopName: settings?.shopName ?? "",
    shopNameEn: settings?.shopNameEn ?? "",
    phone: settings?.phone ?? "",
    address: settings?.address ?? "",
    currency: settings?.currency ?? "ريال",
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-right">
          <Store className="h-5 w-5 text-amber-600" /> بيانات المحل
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label>اسم المحل</Label>
          <Input value={f.shopName} onChange={(e) => setForm({ ...f, shopName: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>الاسم الإنجليزي</Label>
          <Input value={f.shopNameEn} onChange={(e) => setForm({ ...f, shopNameEn: e.target.value })} dir="ltr" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>الهاتف</Label>
            <Input value={f.phone} onChange={(e) => setForm({ ...f, phone: e.target.value })} inputMode="tel" />
          </div>
          <div className="space-y-1.5">
            <Label>العملة</Label>
            <Input value={f.currency} onChange={(e) => setForm({ ...f, currency: e.target.value })} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>العنوان</Label>
          <Input value={f.address} onChange={(e) => setForm({ ...f, address: e.target.value })} />
        </div>
        <Button
          className="w-full bg-stone-900 text-white hover:bg-stone-700"
          disabled={updateMut.isPending}
          onClick={() => {
            if (!f.shopName.trim() || !f.currency.trim()) return toast.error("أدخل اسم المحل والعملة");
            updateMut.mutate({ shopName: f.shopName.trim(), shopNameEn: f.shopNameEn, phone: f.phone, address: f.address, currency: f.currency.trim() });
          }}
        >
          <Save className="ml-2 h-4 w-4" /> حفظ البيانات
        </Button>
      </CardContent>
    </Card>
  );
}

function UsersCard() {
  const current = getSession();
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: number; name: string; username: string; role: "admin" | "cashier"; active: boolean } | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", username: "", pin: "", role: "cashier" as "admin" | "cashier", active: true });

  const utils = trpc.useUtils();
  const { data: users, isLoading } = trpc.auth.usersList.useQuery();

  const invalidate = () => utils.auth.usersList.invalidate();
  const createMut = trpc.auth.userCreate.useMutation({ onSuccess: () => { toast.success("تمت إضافة المستخدم"); setEditOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const updateMut = trpc.auth.userUpdate.useMutation({ onSuccess: () => { toast.success("تم تعديل المستخدم"); setEditOpen(false); invalidate(); }, onError: (e) => toast.error(e.message) });
  const deleteMut = trpc.auth.userDelete.useMutation({
    onSuccess: () => {
      toast.success("تم حذف المستخدم");
      invalidate();
      if (deleting === current?.id) {
        clearSession();
        location.href = "/login";
      }
    },
    onError: (e) => toast.error(e.message),
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", username: "", pin: "", role: "cashier", active: true });
    setEditOpen(true);
  };
  const openEdit = (u: NonNullable<typeof users>[number]) => {
    setEditing(u);
    setForm({ name: u.name, username: u.username, pin: "0000", role: u.role, active: u.active });
    setEditOpen(true);
  };

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-right">
            <ShieldCheck className="h-5 w-5 text-amber-600" /> المستخدمون والصلاحيات
          </CardTitle>
          <Button onClick={openAdd} className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400">
            <Plus className="ml-2 h-4 w-4" /> إضافة مستخدم
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <PageLoading />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(users ?? []).map((u) => (
              <div key={u.id} className="flex items-center gap-3 rounded-xl border p-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-900 font-black text-white">
                  {u.name.slice(0, 1)}
                </div>
                <div className="flex-1 leading-tight">
                  <div className="text-sm font-black">
                    {u.name}
                    <Badge className={`mr-2 ${u.role === "admin" ? "bg-amber-100 text-amber-800 hover:bg-amber-100" : "bg-stone-100 text-stone-600 hover:bg-stone-100"}`}>
                      {u.role === "admin" ? "مدير" : "كاشير"}
                    </Badge>
                    {!u.active && <Badge className="bg-red-100 text-red-700 hover:bg-red-100">موقف</Badge>}
                  </div>
                  <div className="text-xs text-stone-400">{u.username}</div>
                </div>
                <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEdit(u)}>
                  <Pencil className="h-4 w-4 text-stone-500" />
                </Button>
                {u.id !== current?.id && (
                  <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setDeleting(u.id)}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="mt-4 text-xs leading-relaxed text-stone-400">
          المدير يصل لكل الأقسام بما فيها المشتريات والإعدادات والحذف؛ الكاشير يصل للمبيعات والمخزون والخدمات والديون فقط.
        </p>
      </CardContent>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-right">{editing ? "تعديل مستخدم" : "إضافة مستخدم جديد"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>الاسم *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>اسم المستخدم *</Label>
                <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} dir="ltr" disabled={!!editing} />
              </div>
              <div className="space-y-1.5">
                <Label>{editing ? "رمز سري جديد (4 خانات)" : "الرمز السري *"}</Label>
                <Input value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} inputMode="numeric" dir="ltr" placeholder={editing ? "اتركه 0000 لعدم التغيير" : ""} />
              </div>
              <div className="space-y-1.5">
                <Label>الصلاحية</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as "admin" | "cashier" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cashier">كاشير</SelectItem>
                    <SelectItem value="admin">مدير</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {editing && (
              <p className="text-xs text-stone-400">اترك الرمز 0000 لإبقاء الرمز السري الحالي دون تغيير.</p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>إلغاء</Button>
            <Button
              className="bg-amber-500 font-black text-stone-950 hover:bg-amber-400"
              disabled={createMut.isPending || updateMut.isPending}
              onClick={() => {
                if (!form.name.trim() || !form.username.trim()) return toast.error("أدخل الاسم واسم المستخدم");
                const pin = form.pin.trim();
                if (editing) {
                  updateMut.mutate({ id: editing.id, name: form.name.trim(), pin, role: form.role, active: form.active });
                } else {
                  if (pin.length < 4) return toast.error("الرمز السري 4 خانات على الأقل");
                  createMut.mutate({ name: form.name.trim(), username: form.username.trim(), pin, role: form.role });
                }
              }}
            >
              حفظ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title="حذف هذا المستخدم؟"
        onConfirm={() => deleting !== null && deleteMut.mutate({ id: deleting })}
      />
    </Card>
  );
}

function BackupCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState(false);
  const utils = trpc.useUtils();
  const importMut = trpc.backup.importAll.useMutation({
    onSuccess: () => {
      toast.success("تمت استعادة البيانات بنجاح — سيتم تحديث الصفحة");
      setTimeout(() => location.reload(), 1500);
    },
    onError: (e) => toast.error(e.message),
  });

  const doExport = async () => {
    try {
      const data = await utils.backup.exportAll.fetch();
      const contents = JSON.stringify(data, null, 2);
      const filename = `نسخة-احتياطية-ابن-عمر-${new Date().toISOString().slice(0, 10)}.json`;

      if (window.IbnOmarAndroid) {
        if (!window.IbnOmarAndroid.saveBackup(filename, contents)) {
          throw new Error("تعذر حفظ النسخة الاحتياطية على الهاتف");
        }
        toast.success("تم حفظ النسخة الاحتياطية في مجلد التنزيلات");
        return;
      }

      const blob = new Blob([contents], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("تم تنزيل النسخة الاحتياطية");
    } catch (e: any) {
      toast.error("فشل إنشاء النسخة الاحتياطية");
    }
  };

  const doImport = async (file: File) => {
    try {
      setRestoring(true);
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.sales)) {
        throw new Error("ملف غير صالح");
      }
      importMut.mutate({ data: parsed });
    } catch (e: any) {
      toast.error(e?.message ?? "فشل استيراد الملف");
      setRestoring(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-right">
          <Download className="h-5 w-5 text-amber-600" /> النسخ الاحتياطي والاستعادة
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm leading-relaxed text-stone-500">
          تُحفظ جميع البيانات في قاعدة بيانات سحابية بشكل دائم وتبقى محفوظة حتى مع تحديث التطبيق.
          خذ نسخة احتياطية دورياً واحتفظ بها، ويمكنك استعادتها في أي وقت.
        </p>
        <Button variant="outline" className="w-full" onClick={doExport}>
          <Download className="ml-2 h-4 w-4 text-emerald-600" /> تنزيل نسخة احتياطية (JSON)
        </Button>
        <Button
          variant="outline"
          className="w-full"
          disabled={restoring}
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="ml-2 h-4 w-4 text-sky-600" />
          {restoring ? "جارٍ الاستعادة..." : "استعادة من نسخة احتياطية"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) doImport(file);
            e.target.value = "";
          }}
        />
        <p className="text-xs text-red-500">
          تحذير: الاستعادة تحل محل جميع البيانات الحالية — خذ نسخة احتياطية أولاً.
        </p>
      </CardContent>
    </Card>
  );
}
