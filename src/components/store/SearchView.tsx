"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowTrendingUpIcon, ClockIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { Lang, Product } from "@/lib/types";
import { pick } from "@/lib/types";
import { ProductCard, priceOf, type Rating } from "./ProductCard";
import { CHIP, H2, norm, tr, WRAP } from "./kit";

const RECENT_KEY = "alnajaar-recent-searches";
const STOP = new Set(["في", "من", "على", "و", "ال", "the", "a", "for", "of", "and"]);

type Cat = { id: string; slug: string; name: string; img: string | null; ids: string[] };

export function SearchView({ lang, products, cats, ratings }: { lang: Lang; products: Product[]; cats: Cat[]; ratings: Record<string, Rating> }) {
  const t = tr(lang);
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [recent, setRecent] = useState<string[]>([]);
  const [type, setType] = useState<string | null>(null);
  const [sort, setSort] = useState<"rel" | "priceAsc" | "priceDesc">("rel");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage once on mount
      setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"));
    } catch { /* storage unavailable */ }
    if (!sp.get("q")) input.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only
  }, []);

  useEffect(() => {
    const id = setTimeout(() => router.replace(q.trim() ? `${pathname}?q=${encodeURIComponent(q.trim())}` : pathname, { scroll: false }), 300);
    return () => clearTimeout(id);
  }, [q, pathname, router]);

  const saveRecent = (term: string) => {
    const s = term.trim();
    if (s.length < 2) return;
    const next = [s, ...recent.filter((x) => norm(x) !== norm(s))].slice(0, 6);
    setRecent(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  const removeRecent = (s: string) => {
    const next = recent.filter((x) => x !== s);
    setRecent(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };

  const hay = useMemo(() => new Map(products.map((p) => [p.id, norm([
    p.name_ar, p.name_en, p.desc_ar, p.desc_en, p.material_ar, p.material_en, p.categories?.name_ar, p.categories?.name_en, ...(p.keywords ?? []),
    ...(p.variants ?? []).flatMap((v) => [v.size_ar, v.size_en, v.color_ar, v.color_en, v.dims]),
  ].filter(Boolean).join(" "))])), [products]);

  const terms = norm(q).split(" ").filter((w) => w && !STOP.has(w));
  const results = useMemo(() => {
    if (!terms.length) return [];
    const scored = products
      .map((p) => {
        const h = hay.get(p.id)!;
        const name = norm(pick(p, "name", lang));
        const hits = terms.filter((w) => h.includes(w)).length;
        return { p, score: hits === terms.length ? hits * 10 + (terms.some((w) => name.includes(w)) ? 5 : 0) : 0 };
      })
      .filter((x) => x.score > 0);
    let out = scored.sort((a, b) => b.score - a.score).map((x) => x.p);
    if (sort === "priceAsc") out = [...out].sort((a, b) => priceOf(a) - priceOf(b));
    if (sort === "priceDesc") out = [...out].sort((a, b) => priceOf(b) - priceOf(a));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- terms derives from q
  }, [q, products, hay, sort, lang]);

  const typeOptions = cats.filter((c) => results.some((p) => c.ids.includes(p.category_id ?? "")));
  const shown = type ? results.filter((p) => cats.find((c) => c.slug === type)?.ids.includes(p.category_id ?? "")) : results;
  const suggestions = q.trim() ? results.slice(0, 5) : [];
  const trending = lang === "ar" ? ["ملاية كينج", "جهاز عروسة", "كوفرتة شتوي", "بشاكير قطن", "طقم أطفال"] : ["King sheet", "Bridal bundle", "Winter coverlet", "Cotton towels", "Kids set"];
  const popular = products.filter((p) => (p.variants ?? []).some((v) => v.stock > 0)).slice(0, 4);

  const highlight = (text: string) => {
    if (!terms.length) return text;
    // highlight the first matching word in the visible name
    const words = text.split(/(\s+)/);
    return words.map((w, i) => (terms.some((x) => norm(w).includes(x)) ? <mark key={i} className="bg-gold-pale text-text">{w}</mark> : w));
  };

  const go = (s: string) => { setQ(s); saveRecent(s); input.current?.blur(); };

  return (
    <>
      <div className="bg-soft">
        <div className={`${WRAP} py-6 md:py-8`}>
          <form role="search" onSubmit={(e) => { e.preventDefault(); saveRecent(q); input.current?.blur(); }} className="mx-auto flex max-w-[880px] items-center gap-3">
            <label htmlFor="q" className="sr-only">{t("بحث في المتجر", "Search the store")}</label>
            <div className="relative min-w-0 flex-1">
              <MagnifyingGlassIcon className="pointer-events-none absolute start-5 top-1/2 size-[22px] -translate-y-1/2" />
              <input ref={input} id="q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setType(null); }} placeholder={t("بحث عن مفرش، ملاية، فوطة، مقاس…", "Search sheets, towels, sizes…")} autoComplete="off" enterKeyHint="search" className="h-14 w-full min-w-0 rounded-full border-2 border-text bg-white ps-14 pe-12 text-[17px] [&::-webkit-search-cancel-button]:hidden" />
              {q && <button type="button" onClick={() => { setQ(""); input.current?.focus(); }} aria-label={t("مسح البحث", "Clear search")} className="absolute end-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full hover:bg-soft"><XMarkIcon className="size-5" /></button>}
            </div>
            <button type="button" onClick={() => router.back()} className="min-h-11 min-w-0 flex-none px-1 font-semibold underline underline-offset-4">{t("إلغاء", "Cancel")}</button>
          </form>
          {suggestions.length > 0 && (
            <ul className="mx-auto mt-3 flex max-w-[880px] list-none flex-col rounded-2xl bg-white p-2 shadow-sm" aria-label={t("اقتراحات", "Suggestions")}>
              {suggestions.map((p) => (
                <li key={p.id}>
                  <Link href={`/${lang}/p/${p.slug}`} onClick={() => saveRecent(q)} className="flex min-h-12 items-center gap-3 rounded-xl px-3 py-1.5 hover:bg-soft">
                    <MagnifyingGlassIcon className="size-4 flex-none text-muted" />
                    <span className="truncate">{highlight(pick(p, "name", lang))}</span>
                    <span className="ms-auto flex-none text-sm text-muted">{p.categories ? (lang === "ar" ? p.categories.name_ar : p.categories.name_en) : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className={`${WRAP} pt-8`}>
        {!q.trim() ? (
          <div className="flex flex-col gap-8">
            {recent.length > 0 && (
              <section aria-labelledby="rc-h" className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 id="rc-h" className="m-0 text-lg font-bold">{t("عمليات البحث الأخيرة", "Recent searches")}</h2>
                  <button type="button" onClick={() => { setRecent([]); try { localStorage.removeItem(RECENT_KEY); } catch { /* */ } }} className="min-h-11 text-sm font-semibold underline underline-offset-2">{t("مسح الكل", "Clear all")}</button>
                </div>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {recent.map((s) => (
                    <li key={s} className="flex items-center rounded-full border border-line bg-white">
                      <button type="button" onClick={() => go(s)} className="flex min-h-11 items-center gap-2 ps-4 pe-1 text-[15px]"><ClockIcon className="size-4 text-muted" />{s}</button>
                      <button type="button" onClick={() => removeRecent(s)} aria-label={t(`إزالة ${s}`, `Remove ${s}`)} className="flex size-10 items-center justify-center rounded-full hover:bg-soft"><XMarkIcon className="size-4" /></button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section aria-labelledby="tr-h" className="flex flex-col gap-3">
              <h2 id="tr-h" className="m-0 text-lg font-bold">{t("الناس بتدوّر على", "Popular searches")}</h2>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {trending.map((s) => <li key={s}><button type="button" onClick={() => go(s)} className={CHIP(false)}><ArrowTrendingUpIcon className="size-4" />{s}</button></li>)}
              </ul>
            </section>
            <section aria-labelledby="sc-h" className="flex flex-col gap-3">
              <h2 id="sc-h" className="m-0 text-lg font-bold">{t("التسوّق حسب القسم", "Shop by category")}</h2>
              <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
                {cats.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/${lang}/c/${c.slug}`} className="flex min-h-16 items-center gap-3 rounded-xl border border-line p-2 pe-3 font-semibold hover:border-line-2">
                      <span className="relative size-12 flex-none overflow-hidden rounded-lg bg-soft">{c.img && <Image src={c.img} alt="" fill sizes="48px" className="object-cover" />}</span>
                      <span className="truncate">{c.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            {popular.length > 0 && (
              <section aria-labelledby="pp-h" className="flex flex-col gap-6 pt-4">
                <h2 id="pp-h" className={H2}>{t("الأكتر طلباً دلوقتي", "Popular right now")}</h2>
                <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6 md:gap-y-10">{popular.map((p) => <ProductCard key={p.id} product={p} lang={lang} rating={ratings[p.id]} />)}</div>
              </section>
            )}
          </div>
        ) : results.length ? (
          <section aria-labelledby="res-h" className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 id="res-h" className="m-0 text-xl font-bold md:text-2xl" aria-live="polite">{t(results.length === 1 ? `نتيجة واحدة لـ «${q.trim()}»` : `${results.length} نتيجة لـ «${q.trim()}»`, results.length === 1 ? `1 result for “${q.trim()}”` : `${results.length} results for “${q.trim()}”`)}</h1>
              <label className="flex items-center gap-2 text-sm text-muted">
                {t("ترتيب", "Sort")}
                <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-11 rounded-full border-[1.5px] border-line bg-white px-4 text-[15px] text-text">
                  <option value="rel">{t("الأقرب للبحث", "Best match")}</option>
                  <option value="priceAsc">{t("السعر: من الأقل", "Price: low to high")}</option>
                  <option value="priceDesc">{t("السعر: من الأعلى", "Price: high to low")}</option>
                </select>
              </label>
            </div>
            {typeOptions.length > 1 && (
              <div role="group" aria-label={t("فلترة حسب القسم", "Filter by category")} className="no-scrollbar flex gap-2 overflow-x-auto">
                <button type="button" aria-pressed={!type} onClick={() => setType(null)} className={`${CHIP(!type)} shrink-0`}>{t("الكل", "All")} ({results.length})</button>
                {typeOptions.map((c) => <button key={c.slug} type="button" aria-pressed={type === c.slug} onClick={() => setType(c.slug)} className={`${CHIP(type === c.slug)} shrink-0`}>{c.name}</button>)}
              </div>
            )}
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6 md:gap-y-10">{shown.map((p) => <ProductCard key={p.id} product={p} lang={lang} rating={ratings[p.id]} />)}</div>
          </section>
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-2xl bg-soft px-6 py-14 text-center">
            <h1 className="m-0 text-xl font-bold">{t(`مفيش نتايج لـ «${q.trim()}»`, `No results for “${q.trim()}”`)}</h1>
            <p className="m-0 max-w-[440px] text-muted">{t("ممكن تكون في غلطة في الكتابة، أو الكلمة محتاجة تكون أعم زي «ملاية» أو «فوطة».", "Check the spelling, or try a broader word like “sheet” or “towel”.")}</p>
            <div className="flex flex-wrap justify-center gap-2">{trending.slice(0, 3).map((s) => <button key={s} type="button" onClick={() => go(s)} className={CHIP(false)}>{s}</button>)}</div>
            <Link href={`/${lang}/shop`} className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-semibold text-white">{t("كل المنتجات", "All products")}</Link>
          </div>
        )}
      </div>
    </>
  );
}
