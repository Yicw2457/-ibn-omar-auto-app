import { useState } from "react";
import type { ReactNode } from "react";
import { NavLink, Navigate, useLocation, useNavigate } from "react-router";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  HandCoins,
  Wallet,
  Truck,
  Wrench,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
} from "lucide-react";
import { Logo, LogoMark } from "./Logo";
import { clearSession, getSession } from "@/lib/session";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "sonner";

type NavItem = {
  to: string;
  label: string;
  icon: any;
  adminOnly?: boolean;
  end?: boolean;
};

const NAV: NavItem[] = [
  { to: "/", label: "الرئيسية", icon: LayoutDashboard, end: true },
  { to: "/inventory", label: "المخزون والتسعير", icon: Package },
  { to: "/sale", label: "بيع جديد", icon: ShoppingCart },
  { to: "/debts", label: "ديون العملاء", icon: HandCoins },
  { to: "/finance", label: "الحسابات المالية", icon: Wallet },
  { to: "/purchases", label: "المشتريات والموردون", icon: Truck, adminOnly: true },
  { to: "/services", label: "خدمات المحل", icon: Wrench },
  { to: "/settings", label: "الإعدادات", icon: Settings, adminOnly: true },
];

const TITLES: Record<string, string> = {
  "/": "لوحة التحكم",
  "/inventory": "المخزون وجدول التسعير",
  "/sale": "فاتورة بيع جديدة",
  "/debts": "ديون العملاء والحسابات الآجلة",
  "/finance": "الحسابات المالية",
  "/purchases": "المشتريات والموردون",
  "/services": "خدمات المحل",
  "/settings": "الإعدادات",
};

export default function AppLayout({ children }: { children: ReactNode }) {
  const user = getSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const items = NAV.filter((i) => !i.adminOnly || user.role === "admin");
  const title = TITLES[location.pathname] ?? "ابن عمر لخدمات السيارات";

  const logout = () => {
    clearSession();
    toast.success("تم تسجيل الخروج");
    navigate("/login", { replace: true });
  };

  const mainTabs = items.slice(0, 4);
  const moreTabs = items.slice(4);

  return (
    <div className="min-h-dvh bg-background">
      {/* الشريط الجانبي - سطح المكتب */}
      <aside className="fixed inset-y-0 right-0 z-40 hidden w-64 flex-col bg-[#1C1917] text-[#E7E5E4] lg:flex">
        <div className="p-5 text-[#FAFAF9]">
          <Logo />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors ${
                  isActive
                    ? "bg-amber-500 text-stone-950"
                    : "text-stone-300 hover:bg-stone-800 hover:text-white"
                }`
              }
            >
              <item.icon className="h-5 w-5 shrink-0" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-stone-800 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500 font-black text-stone-950">
              {user.name.slice(0, 1)}
            </div>
            <div className="flex-1 leading-tight">
              <div className="text-sm font-bold">{user.name}</div>
              <div className="text-xs text-stone-400">{user.role === "admin" ? "مدير" : "كاشير"}</div>
            </div>
            <button
              onClick={logout}
              className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-white"
              aria-label="تسجيل الخروج"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </aside>

      {/* الشريط العلوي - الجوال */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#1C1917] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2">
          <LogoMark size={34} />
          <div className="leading-tight">
            <div className="text-sm font-black">ابن عمر لخدمات السيارات</div>
            <div className="text-[10px] text-stone-400">{title}</div>
          </div>
        </div>
        <button
          onClick={logout}
          className="rounded-lg p-2 text-stone-300 hover:bg-stone-800"
          aria-label="تسجيل الخروج"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      {/* المحتوى */}
      <main className="pb-24 lg:pb-10 lg:pr-64">
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 lg:px-8 lg:pt-8">
          <h1 className="mb-4 hidden text-2xl font-black lg:block">{title}</h1>
          {children}
        </div>
      </main>

      {/* شريط التنقل السفلي - الجوال */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="grid grid-cols-5">
          {mainTabs.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold ${
                  isActive ? "tab-active" : "text-stone-500"
                }`
              }
            >
              <item.icon className="h-6 w-6" />
              {item.label.split(" ")[0]}
            </NavLink>
          ))}
          <button
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold text-stone-500"
          >
            {moreOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            المزيد
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl">
          <SheetHeader>
            <SheetTitle className="text-right">الأقسام</SheetTitle>
          </SheetHeader>
          <div className="grid gap-2 py-4">
            {moreTabs.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMoreOpen(false)}
                className="flex items-center justify-between rounded-xl border px-4 py-3.5 text-sm font-bold"
              >
                <span className="flex items-center gap-3">
                  <item.icon className="h-5 w-5 text-amber-600" />
                  {item.label}
                </span>
                <ChevronLeft className="h-4 w-4 text-stone-400" />
              </NavLink>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
