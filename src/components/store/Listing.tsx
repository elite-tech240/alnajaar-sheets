"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AdjustmentsHorizontalIcon, CheckIcon, ChevronDownIcon, GiftIcon, Squares2X2Icon, StopIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { Lang, Product } from "@/lib/types";
import { ProductCard, priceOf, type Rating } from "./ProductCard";
import { CHIP, ICON_BTN, norm, tr, WRAP } from "./kit";

type Opt = { key: string; label: string; hint?: string; hex?: string };
type SortKey = "best" | "new" | "priceAsc" | "priceDesc";

export function Listing({
  lang, products, types, ratings, title, sub, crumbs, bundle,
}: {
  lang: Lang;
  products: Product[];
  types: { key: string; label: string; ids: string[] }[];
  ratings: Record<string, Rating>;
  title: string;
  sub: string;
  crumbs: { href: string; label: string }[];
  bundle: { percent: number; min: number } | null;
}) {
  const t = tr(lang);
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const sizes: Opt[] = useMemo(() => {
    const m = new Map<string, Opt & { o: number }>();
    products.forEach((p) => p.variants?.forEach((v) => {
      if (!m.has(v.size_en)) m.set(v.size_en, { key: v.size_en, label: lang === "ar" ? v.size_ar : v.size_en, hint: v.dims ?? undefined, o: v.sort % 10 });
    }));
    return [...m.values()].sort((a, b) => a.o - b.o);
  }, [products, lang]);
  const colors: Opt[] = useMemo(() => {
    const m = new Map<string, Opt>();
    products.forEach((p) => p.variants?.forEach((v) => !m.has(v.color_en) && m.set(v.color_en, { key: v.color_en, label: lang === "ar" ? v.color_ar : v.color_en, hex: v.color_hex })));
    return [...m.values()];
  }, [products, lang]);

  // URL params may carry either language's label (links from the menu and the finder)
  const fromParam = (name: string, opts: Opt[], field: "size" | "color") => {
    const raw = sp.get(name);
    if (!raw) return [];
    const wanted = raw.split(",").map(norm);
    return opts
      .filter((o) => {
        const v = products.flatMap((p) => p.variants ?? []).find((x) => (field === "size" ? x.size_en : x.color_en) === o.key);
        const names = v ? (field === "size" ? [v.size_ar, v.size_en] : [v.color_ar, v.color_en]).map(norm) : [norm(o.key)];
        return names.some((n) => wanted.includes(n));
      })
      .map((o) => o.key);
  };

  const [fType, setFType] = useState<string[]>(() => (sp.get("type") ? sp.get("type")!.split(",") : []));
  const [fSize, setFSize] = useState<string[]>(() => fromParam("size", sizes, "size"));
  const [fColor, setFColor] = useState<string[]>(() => fromParam("color", colors, "color"));
  const [sale, setSale] = useState(sp.get("sale") === "1");
  const [avail, setAvail] = useState(false);
  const [sort, setSort] = useState<SortKey>("best");
  const [open, setOpen] = useState<null | "type" | "size" | "color">(null);
  const [sheet, setSheet] = useState(false);
  const [cols, setCols] = useState<1 | 2>(2);
  const [shown, setShown] = useState(12);
  const barRef = useRef<HTMLDivElement>(null);

  // keep the URL shareable without adding history entries
  useEffect(() => {
    const q = new URLSearchParams();
    if (fType.length) q.set("type", fType.join(","));
    if (fSize.length) q.set("size", fSize.join(","));
    if (fColor.length) q.set("color", fColor.join(","));
    if (sale) q.set("sale", "1");
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [fType, fSize, fColor, sale, pathname, router]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!barRef.current?.contains(e.target as Node)) setOpen(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  useEffect(() => {
    if (!sheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSheet(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [sheet]);

  const list = useMemo(() => {
    const typeIds = fType.length ? new Set(types.filter((x) => fType.includes(x.key)).flatMap((x) => x.ids)) : null;
    let out = products.filter((p) => {
      if (typeIds && !typeIds.has(p.category_id ?? "")) return false;
      if (sale && !(p.compare_price && p.compare_price > priceOf(p))) return false;
      const vs = (p.variants ?? []).filter((v) => (!fSize.length || fSize.includes(v.size_en)) && (!fColor.length || fColor.includes(v.color_en)));
      if ((fSize.length || fColor.length) && !vs.length) return false;
      if (avail && !(fSize.length || fColor.length ? vs : p.variants ?? []).some((v) => v.stock > 0)) return false;
      return true;
    });
    if (sort === "priceAsc") out = [...out].sort((a, b) => priceOf(a) - priceOf(b));
    if (sort === "priceDesc") out = [...out].sort((a, b) => priceOf(b) - priceOf(a));
    if (sort === "new") out = [...out].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return out;
  }, [products, types, fType, fSize, fColor, sale, avail, sort]);

  const toggle = (arr: string[], set: (v: string[]) => void, k: string) => set(arr.includes(k) ? arr.filter((x) => x !== k) : [...arr, k]);
  const clearAll = () => { setFType([]); setFSize([]); setFColor([]); setSale(false); setAvail(false); };
  const chips: { label: string; off: () => void }[] = [
    ...fType.map((k) => ({ label: types.find((x) => x.key === k)?.label ?? k, off: () => toggle(fType, setFType, k) })),
    ...fSize.map((k) => ({ label: sizes.find((x) => x.key === k)?.label ?? k, off: () => toggle(fSize, setFSize, k) })),
    ...fColor.map((k) => ({ label: colors.find((x) => x.key === k)?.label ?? k, off: () => toggle(fColor, setFColor, k) })),
    ...(sale ? [{ label: t("العروض بس", "On sale"), off: () => setSale(false) }] : []),
    ...(avail ? [{ label: t("المتوفر بس", "In stock"), off: () => setAvail(false) }] : []),
  ];

  const sorts: [SortKey, string][] = [["best", t("الأكتر مبيعاً", "Best selling")], ["new", t("الأحدث", "Newest")], ["priceAsc", t("السعر: من الأقل", "Price: low to high")], ["priceDesc", t("السعر: من الأعلى", "Price: high to low")]];
  const groups: { id: "type" | "size" | "color"; label: string; opts: Opt[]; sel: string[]; set: (v: string[]) => void }[] = [
    ...(types.length > 1 ? [{ id: "type" as const, label: t("النوع", "Type"), opts: types.map((x) => ({ key: x.key, label: x.label })), sel: fType, set: setFType }] : []),
    { id: "size", label: t("المقاس", "Size"), opts: sizes, sel: fSize, set: setFSize },
    { id: "color", label: t("اللون", "Colour"), opts: colors, sel: fColor, set: setFColor },
  ];

  const optionList = (g: (typeof groups)[number], compact = false): ReactNode =>
    g.id === "color" ? (
      <div className={`grid gap-1 ${compact ? "grid-cols-2" : "grid-cols-1"}`}>
        {g.opts.map((o) => {
          const on = g.sel.includes(o.key);
          return (
            <button key={o.key} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(g.sel, g.set, o.key)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-start text-[15px] hover:bg-soft">
              <span className="size-6 flex-none rounded-full border border-line" style={{ background: o.hex, boxShadow: on ? "0 0 0 2px #fff, 0 0 0 4px #1C1C1C" : undefined }} />
              <span className="flex-1">{o.label}</span>
              {on && <CheckIcon className="size-4" />}
            </button>
          );
        })}
      </div>
    ) : (
      <div className="flex flex-col gap-1">
        {g.opts.map((o) => {
          const on = g.sel.includes(o.key);
          return (
            <button key={o.key} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(g.sel, g.set, o.key)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-start text-[15px] hover:bg-soft">
              <span className={`flex size-5 flex-none items-center justify-center rounded-md border-[1.5px] ${on ? "border-ink bg-ink text-white" : "border-line-2"}`}>{on && <CheckIcon className="size-3.5" strokeWidth={2.5} />}</span>
              <span className="flex-1">{o.label}</span>
              {o.hint && <span className="text-sm text-muted" dir="ltr">{o.hint}</span>}
            </button>
          );
        })}
      </div>
    );

  const count = (n: number) => t(n === 1 ? "منتج واحد" : `${n.toLocaleString("ar-EG")} منتج`, n === 1 ? "1 product" : `${n} products`);
  const sortSelect = (id: string) => (
    <label htmlFor={id} className="flex min-w-0 items-center gap-2 text-sm text-muted">
      <span className="hidden whitespace-nowrap md:inline">{t("ترتيب حسب", "Sort by")}</span>
      <span className="sr-only md:hidden">{t("ترتيب حسب", "Sort by")}</span>
      <span className="relative w-full min-w-0 md:w-auto">
        <select id={id} value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-11 w-full min-w-0 appearance-none truncate rounded-full border-[1.5px] border-line bg-white ps-4 pe-9 text-[15px] font-medium text-text">
          {sorts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-text" />
      </span>
    </label>
  );

  return (
    <div className={`${WRAP} pt-4 md:pt-5`}>
      <nav aria-label={t("مسار الصفحة", "Breadcrumb")} className="text-sm text-muted">
        <ol className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
          {crumbs.map((c) => (
            <li key={c.href} className="flex items-center gap-2"><Link href={c.href} className="underline underline-offset-2">{c.label}</Link><span aria-hidden="true">/</span></li>
          ))}
          <li aria-current="page" className="text-text">{title}</li>
        </ol>
      </nav>
      <h1 className="m-0 mt-3 text-[28px] font-bold md:text-[38px]">{title}</h1>
      <p className="m-0 mt-1.5 text-muted">{sub ? `${sub} ` : ""}<span aria-live="polite">{count(list.length)}</span></p>

      {/* desktop toolbar */}
      <div ref={barRef} className="mt-5 hidden items-center justify-between gap-3 border-t border-line pt-4 md:flex">
        <div className="flex flex-wrap items-center gap-2">
          {groups.map((g) => (
            <div key={g.id} className="relative">
              <button type="button" onClick={() => setOpen(open === g.id ? null : g.id)} aria-expanded={open === g.id} className={CHIP(g.sel.length > 0)}>
                {g.label}{g.sel.length > 0 && ` (${g.sel.length})`}
                <ChevronDownIcon className={`size-4 transition-transform ${open === g.id ? "rotate-180" : ""}`} />
              </button>
              {open === g.id && (
                <div className="animate-fade-in absolute start-0 top-[calc(100%+8px)] z-20 w-[280px] rounded-2xl border border-line bg-white p-2 shadow-[0_16px_40px_rgba(22,33,42,0.12)]">
                  <div className="max-h-[320px] overflow-y-auto">{optionList(g)}</div>
                  <div className="mt-1 flex justify-between border-t border-line px-1 pt-2">
                    <button type="button" onClick={() => g.set([])} className="min-h-10 px-3 text-sm font-semibold underline underline-offset-2">{t("مسح", "Clear")}</button>
                    <button type="button" onClick={() => setOpen(null)} className="min-h-10 rounded-full bg-ink px-5 text-sm font-semibold text-white">{t(`عرض ${list.length} منتج`, `Show ${list.length}`)}</button>
                  </div>
                </div>
              )}
            </div>
          ))}
          <button type="button" aria-pressed={sale} onClick={() => setSale(!sale)} className={CHIP(sale)}>{t("العروض بس", "On sale")}</button>
          <button type="button" aria-pressed={avail} onClick={() => setAvail(!avail)} className={CHIP(avail)}>{t("المتوفر بس", "In stock")}</button>
        </div>
        {sortSelect("sort-d")}
      </div>

      {/* mobile toolbar */}
      <div className="mt-4 flex items-center gap-2 border-t border-line pt-4 md:hidden">
        <button type="button" onClick={() => setSheet(true)} className={`${CHIP(chips.length > 0)} flex-none`}>
          <AdjustmentsHorizontalIcon className="size-5" />{t("فلترة", "Filter")}{chips.length > 0 && ` (${chips.length})`}
        </button>
        <div className="min-w-0 flex-1">{sortSelect("sort-m")}</div>
        <div role="group" aria-label={t("عدد المنتجات في الصف", "Products per row")} className="flex flex-none rounded-full border-[1.5px] border-line p-0.5">
          <button type="button" aria-pressed={cols === 1} aria-label={t("منتج واحد في الصف", "One per row")} onClick={() => setCols(1)} className={`flex size-9 items-center justify-center rounded-full ${cols === 1 ? "bg-ink text-white" : ""}`}><StopIcon className="size-4" /></button>
          <button type="button" aria-pressed={cols === 2} aria-label={t("منتجين في الصف", "Two per row")} onClick={() => setCols(2)} className={`flex size-9 items-center justify-center rounded-full ${cols === 2 ? "bg-ink text-white" : ""}`}><Squares2X2Icon className="size-4" /></button>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={c.off} aria-label={t(`إزالة الفلتر: ${c.label}`, `Remove filter: ${c.label}`)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-soft ps-3.5 pe-2.5 text-sm font-medium">
              {c.label}<XMarkIcon className="size-4" />
            </button>
          ))}
          <button type="button" onClick={clearAll} className="min-h-9 px-2 text-sm font-semibold underline underline-offset-2">{t("مسح الكل", "Clear all")}</button>
        </div>
      )}

      {list.length ? (
        <>
          <div className={`mt-6 grid gap-x-4 gap-y-8 md:mt-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4 ${cols === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
            {list.slice(0, shown).map((p) => <ProductCard key={p.id} product={p} lang={lang} rating={ratings[p.id]} sizes={cols === 1 ? "(min-width: 768px) 300px, 100vw" : undefined} />)}
          </div>
          <div className="mt-10 flex flex-col items-center gap-3">
            <span className="text-sm text-muted">{t(`معروض ${Math.min(shown, list.length)} من ${list.length} منتج`, `Showing ${Math.min(shown, list.length)} of ${list.length}`)}</span>
            {shown < list.length && <button type="button" onClick={() => setShown(shown + 12)} className="inline-flex min-h-12 items-center rounded-full border-[1.5px] border-text px-7 font-semibold">{t("اعرض أكتر", "Show more")}</button>}
          </div>
        </>
      ) : (
        <div className="mt-10 flex flex-col items-center gap-4 rounded-2xl bg-soft px-6 py-14 text-center">
          <p className="m-0 text-lg font-semibold">{t("مفيش منتجات بالفلاتر دي", "No products match these filters")}</p>
          <p className="m-0 text-muted">{t("ممكن إزالة فلتر أو اتنين.", "Try removing a filter or two.")}</p>
          <button type="button" onClick={clearAll} className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-semibold text-white">{t("مسح كل الفلاتر", "Clear all filters")}</button>
        </div>
      )}

      {bundle && (
        <div className="mt-12 flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-ink p-6 text-white md:p-8">
          <div className="flex items-center gap-4">
            <span className="flex size-12 flex-none items-center justify-center rounded-full bg-white/10 text-gold-light"><GiftIcon className="size-6" /></span>
            <span className="flex flex-col gap-1">
              <b className="text-lg text-gold-light md:text-xl">{t(`خصم ${bundle.percent}٪ على ${bundle.min} قطع أو أكتر`, `${bundle.percent}% off when you buy ${bundle.min} or more`)}</b>
              <span className="text-sm text-[#C7CED4]">{t("الخصم بيتحسب لوحده في السلة.", "The discount is applied automatically in your cart.")}</span>
            </span>
          </div>
          <Link href={`/${lang}/shop`} className="inline-flex min-h-12 items-center rounded-full bg-gold px-6 font-semibold text-ink">{t("كل المنتجات", "All products")}</Link>
        </div>
      )}

      {sheet && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-labelledby="sheet-h">
          <button type="button" tabIndex={-1} aria-label={t("إغلاق", "Close")} onClick={() => setSheet(false)} className="animate-fade-in absolute inset-0 bg-black/40" />
          <div className="absolute inset-y-0 end-0 flex w-[88%] max-w-[380px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 id="sheet-h" className="m-0 text-lg font-bold">{t("فلترة", "Filter")}</h2>
              <button type="button" onClick={() => setSheet(false)} aria-label={t("إغلاق الفلترة", "Close filters")} className={ICON_BTN}><XMarkIcon className="size-6" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-2">
              {groups.map((g) => (
                <fieldset key={g.id} className="m-0 border-0 border-b border-line p-0 py-3 last:border-0">
                  <legend className="mb-1 px-3 pt-2 font-semibold">{g.label}</legend>
                  {optionList(g, true)}
                </fieldset>
              ))}
              <div className="flex flex-col gap-1 py-3">
                {[[sale, setSale, t("العروض بس", "On sale")], [avail, setAvail, t("المتوفر بس", "In stock")]].map(([v, set, l]) => (
                  <button key={l as string} type="button" role="switch" aria-checked={v as boolean} onClick={() => (set as (x: boolean) => void)(!(v as boolean))} className="flex min-h-12 items-center justify-between px-3 text-[15px]">
                    {l as string}
                    <span className={`relative h-7 w-12 rounded-full transition-colors ${v ? "bg-ink" : "bg-line-2"}`}><span className={`absolute top-1 size-5 rounded-full bg-white transition-all ${v ? "start-6" : "start-1"}`} /></span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 border-t border-line p-3">
              <button type="button" onClick={clearAll} className="min-h-12 flex-1 rounded-full border-[1.5px] border-text font-semibold">{t("مسح الكل", "Clear all")}</button>
              <button type="button" onClick={() => setSheet(false)} className="min-h-12 flex-[2] rounded-full bg-ink font-semibold text-white">{t(`عرض ${list.length} منتج`, `Show ${list.length} products`)}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
