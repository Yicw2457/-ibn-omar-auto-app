import { useState } from "react";
import { useNavigate } from "react-router";
import { LogIn } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { setSession } from "@/lib/session";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const trimmedUsername = username.trim();
  const trimmedPin = pin.trim();
  const login = trpc.auth.login.useQuery(
    { username: trimmedUsername, pin: trimmedPin },
    { enabled: false, retry: false },
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedUsername || !trimmedPin) {
      toast.error("أدخل اسم المستخدم والرمز السري");
      return;
    }
    const result = await login.refetch();
    if (result.data) {
      setSession(result.data);
      toast.success(`أهلاً ${result.data.name}`);
      navigate("/", { replace: true });
    } else {
      toast.error("اسم المستخدم أو الرمز السري غير صحيح");
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#1C1917] px-4">
      <div className="w-full max-w-sm rounded-3xl bg-[#FAFAF9] p-8 shadow-2xl">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Logo />
          <p className="text-sm font-semibold text-stone-500">
            نظام إدارة المحل — بنشر، إسبيرات وخدمات السيارات
          </p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="username">اسم المستخدم</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              className="h-12"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pin">الرمز السري</Label>
            <Input
              id="pin"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              autoComplete="current-password"
              className="h-12"
            />
          </div>
          <Button type="submit" className="h-12 w-full bg-amber-500 text-base font-black text-stone-950 hover:bg-amber-400" disabled={login.isFetching}>
            {login.isFetching ? "جارٍ الدخول..." : (
              <span className="flex items-center gap-2">
                <LogIn className="h-5 w-5" /> تسجيل الدخول
              </span>
            )}
          </Button>
        </form>
        <p className="mt-6 text-center text-xs text-stone-400">
          الحساب الافتراضي: admin — الرمز: 1234 (غيّره من الإعدادات)
        </p>
      </div>
    </div>
  );
}
