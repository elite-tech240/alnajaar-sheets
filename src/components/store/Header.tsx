"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bars3Icon, ChatBubbleOvalLeftIcon, ChevronDownIcon, HeartIcon, MagnifyingGlassIcon, ShoppingBagIcon, TruckIcon, UserIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import type { Lang } from "@/lib/types";
import { useCart } from "../cart";
import { useWishlist } from "./providers";
import { ICON_BTN, tr, WRAP } from "./kit";

export type NavItem = {
  slug: string;
  name: string;
  img: string | null;
  subs: { slug: string; name: string }[];
  promo: { slug: string; name: string; img: string | null; tag: string } | null;
};

const SIZES = [["سنجل", "Single", "120×200"], ["دبل", "Double", "160×200"], ["كينج", "King", "180×200"], ["سوبر كينج", "Super King", "200×200"]];

export function Logo({ lang, light = false }: { lang: Lang; light?: boolean }) {
  return (
    <span className="flex items-center gap-3" dir="ltr">
      <svg aria-hidden="true" width="34" height="39" viewBox="0 0 40 46" fill="none">
        <path d="M20 2L37 8v14c0 11-7.5 18.5-17 22C10.5 40.5 3 33 3 22V8z" stroke="#B8913F" strokeWidth="2" />
        <path d="M20 7l12 4.3V22c0 8-5.2 13.6-12 16.4C13.2 35.6 8 30 8 22V11.3z" stroke="#B8913F" strokeWidth="1" />
        <text x="20" y="27" textAnchor="middle" fontFamily="Marcellus, serif" fontSize="12" fill="#B8913F">AR</text>
      </svg>
      <span className="flex flex-col leading-none">
        <span className={`font-display text-[19px] tracking-[0.18em] md:text-[21px] ${light ? "text-gold-light" : "text-ink"}`}>ALNAJAAR</span>
        <span className="mt-[5px] text-[9px] tracking-[0.62em] text-gold-text">SHEETS</span>
      </span>
      <span className="sr-only">{lang === "ar" ? "الرئيسية" : "Home"}</span>
    </span>
  );
}

export function Header({ lang, nav, bar, whatsapp }: { lang: Lang; nav: NavItem[]; bar: string | null; whatsapp: string }) {
  const t = tr(lang);
  const pathname = usePathname();
  const other: Lang = lang === "ar" ? "en" : "ar";
  const switchHref = pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${other}`) || `/${other}`;
  const { count, ready } = useCart();
  const wish = useWishlist();
  const [menu, setMenu] = useState<number | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [openCat, setOpenCat] = useState<number | null>(0);
  const navRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // close menus on navigation
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reset UI when the route changes
  useEffect(() => { setMenu(null); setDrawer(false); }, [pathname]);

  useEffect(() => {
    if (menu === null) return;
    const onDoc = (e: MouseEvent) => { if (!navRef.current?.contains(e.target as Node)) setMenu(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [menu]);

  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [drawer]);

  const m = menu !== null ? nav[menu] : null;
  const L = (p: string) => `/${lang}${p}`;
  const cartLabel = t(`السلة، ${ready ? count : 0} قطع`, `Cart, ${ready ? count : 0} items`);
  const wa = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "").replace(/^0/, "20")}` : null;

  return (
    <>
      {bar && <div className="bg-ink px-4 py-2.5 text-center text-xs text-white md:text-sm">{bar}</div>}
      <header className="relative z-30 border-b border-line bg-white text-text" ref={navRef}>
        <div className={`${WRAP} flex items-center justify-between gap-5 py-2.5 md:py-3.5`}>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setDrawer(true)} aria-label={t("القائمة", "Menu")} aria-expanded={drawer} className={`${ICON_BTN} md:hidden`}>
              <Bars3Icon className="size-6" />
            </button>
            <Link href={L("")} aria-label={t("Alnajaar Sheets — الرئيسية", "Alnajaar Sheets — Home")}>
              <Logo lang={lang} />
            </Link>
          </div>
          <Link href={L("/search")} aria-label={t("بحث في المتجر", "Search the store")} className="hidden h-[46px] max-w-[420px] flex-[1_1_260px] items-center gap-2.5 rounded-full border border-line bg-soft px-4 text-[15px] text-muted md:flex">
            <MagnifyingGlassIcon className="size-5" />
            <span>{t("بحث عن مفرش، فوطة، مقاس…", "Search sheets, towels, sizes…")}</span>
          </Link>
          <div className="flex items-center gap-0.5">
            <Link href={L("/search")} aria-label={t("بحث", "Search")} className={`${ICON_BTN} md:hidden`}><MagnifyingGlassIcon className="size-[22px]" /></Link>
            <Link href={L("/account")} aria-label={t("حسابي", "My account")} className={`${ICON_BTN} hidden md:flex`}><UserIcon className="size-5" /></Link>
            <Link href={L("/wishlist")} aria-label={t(`المفضلة، ${wish.slugs.length}`, `Wishlist, ${wish.slugs.length}`)} className={`${ICON_BTN} relative hidden md:flex`}>
              <HeartIcon className="size-5" />
              {wish.ready && wish.slugs.length > 0 && <span className="absolute end-1 top-1.5 size-2 rounded-full bg-sale" aria-hidden="true" />}
            </Link>
            <Link href={L("/cart")} aria-label={cartLabel} className={`${ICON_BTN} relative`}>
              <ShoppingBagIcon className="size-[22px]" />
              {ready && count > 0 && (
                <span key={count} className="animate-pop absolute end-0.5 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[11px] font-bold text-white">{count}</span>
              )}
            </Link>
            <Link href={switchHref} hrefLang={other} aria-label={t("Switch to English", "التبديل للعربية")} className="ms-1 hidden h-10 min-w-11 items-center justify-center rounded-full border border-line px-3 text-sm font-semibold md:flex">
              {lang === "ar" ? "EN" : "ع"}
            </Link>
          </div>
        </div>

        <nav aria-label={t("الأقسام", "Categories")} className={`${WRAP} hidden pb-1.5 md:block`}>
          <ul className="flex flex-wrap items-center gap-1">
            {nav.map((c, i) => (
              <li key={c.slug}>
                <button
                  type="button"
                  onClick={() => setMenu(menu === i ? null : i)}
                  aria-expanded={menu === i}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium transition-colors ${menu === i ? "bg-soft" : "hover:bg-soft"}`}
                >
                  {c.name}
                  <ChevronDownIcon className={`size-4 transition-transform ${menu === i ? "rotate-180" : ""}`} />
                </button>
              </li>
            ))}
            <li>
              <Link href={L("/shop?sale=1")} className="flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold text-sale hover:bg-soft">{t("العروض", "Offers")}</Link>
            </li>
          </ul>
        </nav>

        {m && (
          <div className="animate-fade-in absolute inset-x-0 top-full hidden border-t border-line bg-white shadow-[0_24px_48px_rgba(22,33,42,0.08)] md:block">
            <div className={`${WRAP} grid grid-cols-[1fr_1fr_320px] gap-10 py-8`}>
              <div className="flex flex-col gap-1">
                <span className="mb-2 text-sm font-semibold text-gold-text">{m.name}</span>
                <Link href={L(`/c/${m.slug}`)} className="py-1.5 font-semibold hover:text-gold-text">{t("كل ", "All ")}{m.name}</Link>
                {m.subs.map((s) => (
                  <Link key={s.slug} href={L(`/c/${s.slug}`)} className="py-1.5 text-body hover:text-text">{s.name}</Link>
                ))}
              </div>
              <div className="flex flex-col gap-1">
                <span className="mb-2 text-sm font-semibold text-gold-text">{t("التسوّق بالمقاس", "Shop by size")}</span>
                {SIZES.map(([ar, en, dims]) => (
                  <Link key={en} href={L(`/c/${m.slug}?size=${encodeURIComponent(lang === "ar" ? ar : en)}`)} className="flex items-baseline justify-between gap-4 py-1.5 text-body hover:text-text">
                    <span>{lang === "ar" ? ar : en}</span>
                    <span className="text-sm text-muted" dir="ltr">{dims} {t("سم", "cm")}</span>
                  </Link>
                ))}
              </div>
              {m.promo && (
                <Link href={L(`/p/${m.promo.slug}`)} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-soft">
                  {m.promo.img && <Image src={m.promo.img} alt="" fill sizes="320px" className="object-cover transition-transform duration-700 group-hover:scale-105" />}
                  <span className="absolute inset-x-3 bottom-3 flex flex-col gap-0.5 rounded-xl bg-white/95 px-4 py-3">
                    <span className="text-xs font-semibold text-gold-text">{m.promo.tag}</span>
                    <span className="font-semibold">{m.promo.name}</span>
                  </span>
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={t("القائمة", "Menu")}>
          <button type="button" aria-label={t("إغلاق القائمة", "Close menu")} tabIndex={-1} onClick={() => setDrawer(false)} className="animate-fade-in absolute inset-0 bg-black/40" />
          <div ref={drawerRef} className="absolute inset-y-0 start-0 flex w-[86%] max-w-[360px] flex-col overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <Logo lang={lang} />
              <button type="button" onClick={() => setDrawer(false)} aria-label={t("إغلاق القائمة", "Close menu")} className={ICON_BTN}><XMarkIcon className="size-6" /></button>
            </div>
            <ul className="flex flex-col px-2 py-2">
              {nav.map((c, i) => (
                <li key={c.slug} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => setOpenCat(openCat === i ? null : i)} aria-expanded={openCat === i} className="flex min-h-14 w-full items-center justify-between px-3 text-start text-base font-semibold">
                    {c.name}
                    <ChevronDownIcon className={`size-5 transition-transform ${openCat === i ? "rotate-180" : ""}`} />
                  </button>
                  {openCat === i && (
                    <div className="flex flex-col pb-3">
                      <Link href={L(`/c/${c.slug}`)} className="min-h-11 px-6 py-2.5 font-medium">{t("كل ", "All ")}{c.name}</Link>
                      {c.subs.map((s) => (
                        <Link key={s.slug} href={L(`/c/${s.slug}`)} className="min-h-11 px-6 py-2.5 text-body">{s.name}</Link>
                      ))}
                    </div>
                  )}
                </li>
              ))}
              <li><Link href={L("/shop?sale=1")} className="flex min-h-14 items-center px-3 text-base font-semibold text-sale">{t("العروض", "Offers")}</Link></li>
            </ul>
            <div className="mt-auto flex flex-col gap-1 border-t border-line bg-soft px-2 py-3">
              <Link href={L("/account")} className="flex min-h-12 items-center gap-3 px-3"><UserIcon className="size-5" />{t("حسابي", "My account")}</Link>
              <Link href={L("/wishlist")} className="flex min-h-12 items-center gap-3 px-3"><HeartIcon className="size-5" />{t("المفضلة", "Wishlist")}</Link>
              <Link href={L("/account?track=1")} className="flex min-h-12 items-center gap-3 px-3"><TruckIcon className="size-5" />{t("تتبّع الطلب", "Track an order")}</Link>
              {wa && <a href={wa} target="_blank" rel="noreferrer" className="flex min-h-12 items-center gap-3 px-3"><ChatBubbleOvalLeftIcon className="size-5" />{t("خدمة العملاء على واتساب", "Chat on WhatsApp")}</a>}
              <Link href={switchHref} hrefLang={other} className="flex min-h-12 items-center gap-3 px-3 font-semibold">{lang === "ar" ? "English" : "العربية"}</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
