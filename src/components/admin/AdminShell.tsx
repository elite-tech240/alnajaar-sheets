"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowRightOnRectangleIcon, ArrowTopRightOnSquareIcon, Bars3Icon, BellIcon, BuildingStorefrontIcon, ChartBarIcon, ChevronDoubleLeftIcon, ChevronDoubleRightIcon,
  ClipboardDocumentListIcon, Cog6ToothIcon, CubeIcon, MegaphoneIcon, PaintBrushIcon, SquaresPlusIcon, StarIcon, TagIcon, UserGroupIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import type { Lang } from "@/lib/types";
import { ToastHost } from "./ui";

type Counts = { orders: number; stock: number; reviews: number };
export type Role = "owner" | "admin" | "orders" | "content";
type AdminCtx = { lang: Lang; tr: (ar: string, en: string) => string; session: Session | null; role: Role; refreshCounts: () => void };
const Ctx = createContext<AdminCtx>({ lang: "ar", tr: (a) => a, session: null, role: "owner", refreshCounts: () => {} });

/** Which admin sections each role can open. */
const ACCESS: Record<Role, string[] | "all"> = {
  owner: "all",
  admin: "all",
  orders: ["/admin", "/admin/orders", "/admin/customers"],
  content: ["/admin", "/admin/products", "/admin/categories", "/admin/offers", "/admin/storefront", "/admin/reviews"],
};
export const canOpen = (role: Role, href: string) => { const a = ACCESS[role]; return a === "all" || a.includes(href); };
export const useAdmin = () => use(Ctx);

const LANG_KEY = "alnajaar-admin-lang";
const COLLAPSE_KEY = "alnajaar-admin-collapsed";

function Shield({ size = 32 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size * 1.15} viewBox="0 0 40 46" fill="none">
      <path d="M20 2L37 8v14c0 11-7.5 18.5-17 22C10.5 40.5 3 33 3 22V8z" stroke="#B8913F" strokeWidth="2" />
      <path d="M20 7l12 4.3V22c0 8-5.2 13.6-12 16.4C13.2 35.6 8 30 8 22V11.3z" stroke="#B8913F" strokeWidth="1" />
      <text x="20" y="27" textAnchor="middle" fontFamily="Marcellus, serif" fontSize="12" fill="#B8913F">AR</text>
    </svg>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLogin = pathname === "/admin/login";
  const [lang, setLang] = useState<Lang>("ar");
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>("owner");
  const [state, setState] = useState<"loading" | "ok" | "denied" | "out">("loading");
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<Counts>({ orders: 0, stock: 0, reviews: 0 });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved preference on mount
      if (saved === "en" || saved === "ar") setLang(saved);
      if (localStorage.getItem(COLLAPSE_KEY) === "1") setCollapsed(true);
    } catch { /* storage unavailable */ }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    const sb = browserClient();
    async function check(s: Session | null) {
      setSession(s);
      if (!s) return setState("out");
      const { data } = await sb.rpc("is_admin");
      if (data) {
        const r = await sb.rpc("my_role");
        if (!r.error && r.data) setRole(r.data as Role);
      }
      setState(data ? "ok" : "denied");
    }
    sb.auth.getSession().then(({ data }) => check(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => check(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (state === "out" && !isLogin) router.replace("/admin/login");
    if (state === "ok" && isLogin) router.replace("/admin");
  }, [state, isLogin, router]);

  const refreshCounts = useCallback(async () => {
    const sb = browserClient();
    const [o, v, r] = await Promise.all([
      sb.from("orders").select("id", { count: "exact", head: true }).eq("status", "new"),
      sb.from("variants").select("id", { count: "exact", head: true }).lte("stock", 3),
      sb.from("reviews").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    setCounts({ orders: o.count ?? 0, stock: v.count ?? 0, reviews: r.error ? 0 : r.count ?? 0 });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load badge counts once signed in
    if (state === "ok") void refreshCounts();
  }, [state, refreshCounts]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- close the drawer on navigation
  useEffect(() => setOpen(false), [pathname]);

  const tr = useCallback((ar: string, en: string) => (lang === "ar" ? ar : en), [lang]);
  const toggleLang = () => {
    const next: Lang = lang === "ar" ? "en" : "ar";
    setLang(next);
    try { localStorage.setItem(LANG_KEY, next); } catch { /* */ }
  };
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try { localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1"); } catch { /* */ }
      return !c;
    });
  const ctx = { lang, tr, session, role, refreshCounts };

  if (isLogin) return <Ctx value={ctx}><ToastHost closeLabel={tr("إغلاق الرسالة", "Close message")}>{children}</ToastHost></Ctx>;

  if (state !== "ok") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        {state === "denied" ? (
          <>
            <p className="max-w-md text-body">{tr("الحساب ده مش عنده صلاحية دخول لوحة التحكم.", "This account doesn't have admin access.")}</p>
            <button type="button" onClick={() => browserClient().auth.signOut()} className="min-h-11 rounded-full bg-ink px-5 font-semibold text-white">{tr("تسجيل الخروج", "Sign out")}</button>
          </>
        ) : (
          <div role="status" className="flex flex-col items-center gap-3"><Shield size={44} /><span className="h-1 w-24 overflow-hidden rounded bg-line"><span className="block h-full w-1/2 animate-[loading_1s_ease-in-out_infinite] rounded bg-gold" /></span><span className="sr-only">{tr("بنحمّل…", "Loading…")}</span></div>
        )}
      </div>
    );
  }

  const allNav = [
    { href: "/admin", label: tr("الرئيسية", "Dashboard"), Icon: SquaresPlusIcon },
    { href: "/admin/orders", label: tr("الطلبات", "Orders"), Icon: ClipboardDocumentListIcon, badge: counts.orders },
    { href: "/admin/products", label: tr("المنتجات والمخزون", "Products & stock"), Icon: CubeIcon, badge: counts.stock },
    { href: "/admin/categories", label: tr("الأقسام", "Categories"), Icon: TagIcon },
    { href: "/admin/customers", label: tr("العملاء", "Customers"), Icon: UserGroupIcon },
    { href: "/admin/offers", label: tr("العروض والكوبونات", "Offers & coupons"), Icon: MegaphoneIcon },
    { href: "/admin/storefront", label: tr("واجهة المتجر", "Storefront"), Icon: PaintBrushIcon },
    { href: "/admin/reviews", label: tr("التقييمات", "Reviews"), Icon: StarIcon, badge: counts.reviews },
    { href: "/admin/reports", label: tr("التقارير", "Reports"), Icon: ChartBarIcon },
    { href: "/admin/settings", label: tr("الإعدادات", "Settings"), Icon: Cog6ToothIcon },
  ];
  const nav = allNav.filter((n) => canOpen(role, n.href));
  const section = "/admin" + (pathname.replace(/^\/admin/, "").match(/^\/[^/]+/)?.[0] ?? "");
  const allowed = canOpen(role, section);
  const roleName: Record<Role, string> = { owner: tr("المالك", "Owner"), admin: tr("مدير", "Admin"), orders: tr("الطلبات", "Orders"), content: tr("المحتوى", "Content") };
  const label = collapsed ? "md:sr-only" : "";
  const item = (on: boolean) =>
    `relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors ${on ? "bg-ink-2 text-gold-light" : "text-[#C7CED4] hover:bg-ink-2/60 hover:text-white"} ${collapsed ? "md:justify-center md:px-0" : ""}`;
  const Collapse = (lang === "ar") !== collapsed ? ChevronDoubleRightIcon : ChevronDoubleLeftIcon;
  const rawEmail = session?.user.email ?? "";
  const email = rawEmail.endsWith("@team.alnajaar.app") ? rawEmail.split("@")[0] : rawEmail;
  const totalAlerts = counts.orders + counts.reviews;

  const sidebar = (
    <div className="flex h-full flex-col gap-1 overflow-y-auto px-3 py-4">
      <div className={`flex items-center justify-between gap-2 px-1.5 pb-4 ${collapsed ? "md:flex-col md:px-0" : ""}`}>
        <Link href="/admin" className="flex items-center gap-2.5">
          <Shield size={30} />
          <span className={`flex flex-col leading-tight ${label}`}>
            <span className="font-display text-lg tracking-[0.14em] text-gold-light" dir="ltr">ALNAJAAR</span>
            <span className="text-[11px] text-[#9AA6B0]">{tr("لوحة التحكم", "Admin panel")}</span>
          </span>
        </Link>
        <button type="button" onClick={toggleCollapsed} aria-label={collapsed ? tr("توسيع القائمة", "Expand menu") : tr("تصغير القائمة", "Collapse menu")} aria-expanded={!collapsed} className="hidden size-9 items-center justify-center rounded-lg text-[#9AA6B0] hover:bg-ink-2 hover:text-white md:flex">
          <Collapse className="size-5" />
        </button>
        <button type="button" onClick={() => setOpen(false)} aria-label={tr("إغلاق القائمة", "Close menu")} className="flex size-11 items-center justify-center rounded-lg text-[#C7CED4] md:hidden"><XMarkIcon className="size-6" /></button>
      </div>
      <nav aria-label={tr("أقسام لوحة التحكم", "Admin sections")} className="flex flex-col gap-0.5">
        {nav.map(({ href, label: l, Icon, badge }) => {
          const on = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} title={collapsed ? l : undefined} className={item(on)}>
              {on && <span aria-hidden="true" className="absolute inset-y-2 end-0 w-[3px] rounded-full bg-gold" />}
              <Icon className="size-[22px] shrink-0" />
              <span className={`flex-1 ${label}`}>{l}</span>
              {!!badge && <span className={`min-w-6 rounded-full bg-gold px-1.5 text-center text-xs leading-6 font-bold text-ink ${collapsed ? "md:absolute md:end-1 md:top-0.5 md:min-w-5 md:text-[10px] md:leading-5" : ""}`} aria-label={tr(`${badge} محتاج متابعة`, `${badge} need attention`)}>{badge}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 border-t border-[#2C3A46] pt-3">
        <a href={`/${lang}`} target="_blank" rel="noreferrer" title={collapsed ? tr("عرض المتجر", "View store") : undefined} className={item(false)}>
          <BuildingStorefrontIcon className="size-[22px] shrink-0" />
          <span className={`flex-1 ${label}`}>{tr("عرض المتجر", "View store")}</span>
          <ArrowTopRightOnSquareIcon className={`size-4 opacity-60 ${label}`} />
        </a>
        <button type="button" onClick={() => browserClient().auth.signOut()} title={collapsed ? tr("خروج", "Sign out") : undefined} className={item(false)}>
          <ArrowRightOnRectangleIcon className={`size-[22px] shrink-0 ${lang === "ar" ? "-scale-x-100" : ""}`} />
          <span className={label}>{tr("خروج", "Sign out")}</span>
        </button>
      </div>
    </div>
  );

  return (
    <Ctx value={ctx}>
      <ToastHost closeLabel={tr("إغلاق الرسالة", "Close message")}>
        <div className="flex min-h-dvh">
          <aside aria-label={tr("قائمة الإدارة", "Admin menu")} className={`sticky top-0 hidden h-dvh shrink-0 bg-ink transition-[width] duration-300 md:block ${collapsed ? "w-[76px]" : "w-[248px]"}`}>{sidebar}</aside>

          {open && <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(false)} className="animate-fade-in fixed inset-0 z-40 bg-ink/50 md:hidden" />}
          <aside aria-label={tr("قائمة الإدارة", "Admin menu")} aria-hidden={!open} inert={!open} className={`fixed inset-y-0 start-0 z-50 w-[272px] bg-ink shadow-2xl transition-transform duration-300 md:hidden ${open ? "translate-x-0" : lang === "ar" ? "translate-x-full" : "-translate-x-full"}`}>{sidebar}</aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-white/95 px-4 py-2.5 backdrop-blur md:px-8">
              <button type="button" onClick={() => setOpen(true)} aria-label={tr("فتح القائمة", "Open menu")} aria-expanded={open} className="flex size-11 items-center justify-center rounded-full hover:bg-soft md:hidden"><Bars3Icon className="size-6" /></button>
              <span className="flex-1" />
              <button type="button" onClick={toggleLang} className="flex h-10 min-w-11 items-center justify-center rounded-full border border-line px-3 text-sm font-semibold" aria-label={tr("Switch to English", "التبديل للعربية")}>{lang === "ar" ? "EN" : "ع"}</button>
              <Link href={counts.orders ? "/admin/orders" : counts.reviews ? "/admin/reviews" : "/admin"} aria-label={tr(`التنبيهات: ${totalAlerts}`, `Alerts: ${totalAlerts}`)} className="relative flex size-10 items-center justify-center rounded-full border border-line">
                <BellIcon className="size-5" />
                {totalAlerts > 0 && <span className="absolute end-1.5 top-1.5 size-2.5 rounded-full border-2 border-white bg-sale" aria-hidden="true" />}
              </Link>
              <span className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-full bg-ink text-sm font-bold text-gold-light uppercase" aria-hidden="true">{email.slice(0, 1)}</span>
                <span className="hidden max-w-[180px] flex-col leading-tight sm:flex"><span className="truncate text-sm font-semibold" dir="ltr">{email}</span><span className="text-xs text-muted">{roleName[role]}</span></span>
              </span>
            </header>
            <main key={pathname} className="flex min-w-0 flex-1 flex-col bg-[#F7F6F3] px-4 py-6 md:px-8 md:py-7">
              {allowed ? children : (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                  <p className="m-0 text-lg font-semibold">{tr("الصفحة دي مش ضمن صلاحيات حسابك", "This page isn't part of your account's access")}</p>
                  <Link href="/admin" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-semibold text-white">{tr("الرجوع للرئيسية", "Back to the dashboard")}</Link>
                </div>
              )}
            </main>
          </div>
        </div>
      </ToastHost>
    </Ctx>
  );
}
