"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import type { Lang, Product } from "@/lib/types";
import { pick } from "@/lib/types";
import type { Faq } from "@/lib/settings";
import { formatPrice } from "@/lib/i18n";
import { imageUrl, browserClient } from "@/lib/supabase";
import { ProductCard, colorsOf, priceOf, type Rating } from "../ProductCard";
import { CHIP, EYEBROW, H2, normPhone, PHONE_RE, tr, WRAP } from "../kit";

type Tab = { label: string; ids: string[] | null };

export function BestSellers({ lang, products, tabs, ratings }: { lang: Lang; products: Product[]; tabs: Tab[]; ratings: Record<string, Rating> }) {
  const t = tr(lang);
  const [tab, setTab] = useState(0);
  const ids = tabs[tab]?.ids;
  const list = products.filter((p) => !ids || ids.includes(p.category_id ?? "")).slice(0, 4);
  return (
    <section aria-labelledby="best-h" className={`${WRAP} pt-14 md:pt-24`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className={EYEBROW}>{t("المفضّل عند عملائنا", "Our customers' favourites")}</span>
          <h2 id="best-h" className={H2}>{t("الأكتر مبيعاً", "Best sellers")}</h2>
        </div>
        <Link href={`/${lang}/shop`} className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">{t("كل المنتجات ←", "All products →")}</Link>
      </div>
      <div role="group" aria-label={t("فلترة حسب النوع", "Filter by type")} className="no-scrollbar mt-6 flex gap-2 overflow-x-auto">
        {tabs.map((x, i) => (
          <button key={x.label} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} className={`${CHIP(tab === i)} shrink-0`}>{x.label}</button>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6 md:gap-y-10">
        {list.map((p) => <ProductCard key={p.id} product={p} lang={lang} rating={ratings[p.id]} />)}
      </div>
      {list.length === 0 && <p className="mt-6 text-muted">{t("مفيش منتجات في القسم ده لسه.", "No products in this section yet.")}</p>}
    </section>
  );
}

export function Finder({ lang, products, types }: { lang: Lang; products: Product[]; types: { label: string; slug: string; ids: string[] }[] }) {
  const t = tr(lang);
  const sizes = useMemo(() => {
    const m = new Map<string, { ar: string; en: string; dims: string | null }>();
    products.forEach((p) => p.variants?.forEach((v) => !m.has(v.size_en) && m.set(v.size_en, { ar: v.size_ar, en: v.size_en, dims: v.dims })));
    return [...m.values()].slice(0, 5);
  }, [products]);
  const colors = useMemo(() => {
    const m = new Map<string, { ar: string; en: string; hex: string }>();
    products.forEach((p) => colorsOf(p).forEach((v) => !m.has(v.color_en) && m.set(v.color_en, { ar: v.color_ar, en: v.color_en, hex: v.color_hex })));
    return [...m.values()].slice(0, 6);
  }, [products]);
  const [ti, setTi] = useState(0);
  const [si, setSi] = useState(Math.min(2, Math.max(0, sizes.length - 1)));
  const [ci, setCi] = useState(0);
  const type = types[ti];
  const size = sizes[si];
  const color = colors[ci];

  const results = useMemo(() => {
    const pool = products.filter((p) => !type || type.ids.includes(p.category_id ?? ""));
    const score = (p: Product) =>
      (p.variants ?? []).reduce((best, v) => Math.max(best, (v.stock > 0 ? 1 : 0) + (v.size_en === size?.en ? 2 : 0) + (v.color_en === color?.en ? 2 : 0)), 0);
    return [...pool].sort((a, b) => score(b) - score(a)).slice(0, 3);
  }, [products, type, size, color]);

  if (!types.length) return null;
  const q = new URLSearchParams();
  if (size) q.set("size", size[lang]);
  if (color) q.set("color", color[lang]);
  const summary = [type?.label, size ? `${size[lang]}${size.dims ? ` (${size.dims} ${t("سم", "cm")})` : ""}` : "", color?.[lang]].filter(Boolean).join(" · ");

  return (
    <section id="finder" aria-labelledby="fd-h" className={`${WRAP} scroll-mt-6 pt-14 md:pt-24`}>
      <div className="grid grid-cols-1 items-start gap-8 rounded-2xl bg-soft p-5 md:grid-cols-2 md:gap-10 md:p-10">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <span className={EYEBROW}>{t("الاختيار صعب؟", "Not sure what to pick?")}</span>
            <h2 id="fd-h" className={H2}>{t("الطقم المظبوط لسريرك", "The right set for your bed")}</h2>
          </div>
          <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
            <legend className="mb-2.5 text-[15px] font-semibold">{t("نوع المنتج", "Product type")}</legend>
            <div className="flex flex-wrap gap-2">
              {types.map((x, i) => <button key={x.slug} type="button" aria-pressed={ti === i} onClick={() => setTi(i)} className={`${CHIP(ti === i)} !min-h-11 !px-4 !text-sm !font-semibold`}>{x.label}</button>)}
            </div>
          </fieldset>
          {sizes.length > 0 && (
            <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
              <legend className="mb-2.5 text-[15px] font-semibold">{t("مقاس السرير", "Bed size")}</legend>
              <div className="flex flex-wrap gap-2">
                {sizes.map((x, i) => <button key={x.en} type="button" aria-pressed={si === i} onClick={() => setSi(i)} className={`${CHIP(si === i)} !min-h-11 !px-4 !text-sm !font-semibold`}>{x[lang]}</button>)}
              </div>
            </fieldset>
          )}
          {colors.length > 0 && (
            <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
              <legend className="mb-2.5 text-[15px] font-semibold">{t("اللون", "Colour")}</legend>
              <div className="flex flex-wrap gap-2.5">
                {colors.map((x, i) => (
                  <button key={x.en} type="button" aria-pressed={ci === i} aria-label={x[lang]} title={x[lang]} onClick={() => setCi(i)} className="size-10 rounded-full" style={{ background: x.hex, border: ci === i ? "3px solid #fff" : "1px solid #E7E3DC", boxShadow: ci === i ? "0 0 0 2px #1C1C1C" : undefined }} />
                ))}
              </div>
            </fieldset>
          )}
        </div>
        <div aria-live="polite" className="flex flex-col gap-4">
          <span className="text-sm text-muted">{t("ترشيحاتك · ", "Your picks · ")}<b className="text-text">{summary}</b></span>
          <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0">
            {results.map((p) => {
              const img = imageUrl(p.images?.[0]);
              return (
                <li key={p.id}>
                  <Link href={`/${lang}/p/${p.slug}`} className="flex flex-col gap-2 text-text">
                    <span className="relative block aspect-[3/4] overflow-hidden rounded-xl bg-white">{img && <Image src={img} alt="" fill sizes="200px" className="object-cover" />}</span>
                    <span className="line-clamp-2 text-sm leading-snug font-semibold">{pick(p, "name", lang)}</span>
                    <span className="text-sm text-muted">{formatPrice(priceOf(p), lang)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {type && <Link href={`/${lang}/c/${type.slug}?${q}`} className="inline-flex min-h-12 items-center self-start rounded-full bg-ink px-6 font-semibold text-white">{t("كل الترشيحات", "See all picks")}</Link>}
        </div>
      </div>
    </section>
  );
}

export function FaqList({ lang, faq, id = "faq" }: { lang: Lang; faq: Faq[]; id?: string }) {
  const t = tr(lang);
  const [open, setOpen] = useState<number | null>(0);
  if (!faq.length) return null;
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="mx-auto w-full max-w-[880px] scroll-mt-6 px-4 pt-14 md:px-8 md:pt-24">
      <h2 id={`${id}-h`} className={`${H2} text-center`}>{t("أسئلة متكررة", "Frequently asked questions")}</h2>
      <ul className="m-0 mt-8 list-none p-0">
        {faq.map((f, i) => (
          <li key={f.id} className="border-b border-line first:border-t">
            <h3 className="m-0">
              <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} aria-controls={`${id}-a${i}`} className="flex min-h-16 w-full items-center justify-between gap-4 py-3 text-start text-base font-semibold md:text-[17px]">
                {f.q[lang]}
                {open === i ? <MinusIcon className="size-5 shrink-0" /> : <PlusIcon className="size-5 shrink-0" />}
              </button>
            </h3>
            {open === i && <p id={`${id}-a${i}`} className="animate-fade-in m-0 pb-5 leading-relaxed text-body">{f.a[lang]}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Newsletter({ lang, percent }: { lang: Lang; percent: number }) {
  const t = tr(lang);
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = normPhone(phone);
    if (!PHONE_RE.test(p)) return setErr(t("رقم الموبايل لازم يكون مصري من 11 رقم، يبدأ بـ 01", "Enter an 11-digit Egyptian mobile number starting with 01"));
    setErr("");
    setState("busy");
    const { error } = await browserClient().from("subscribers").insert({ phone: p });
    // a duplicate means the number is already signed up — that's still a success for the visitor
    if (error && error.code !== "23505") {
      setState("idle");
      return setErr(t("حصلت مشكلة ومقدرناش نسجّل الرقم. ممكن المحاولة تاني بعد شوية.", "Something went wrong and we couldn't save your number. Please try again shortly."));
    }
    setState("done");
  }

  const pct = lang === "ar" ? `${percent.toLocaleString("ar-EG")}٪` : `${percent}%`;
  return (
    <section aria-labelledby="nl-h" className={`${WRAP} pt-14 md:pt-24`}>
      <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-ink px-5 py-7 text-white md:gap-10 md:px-12 md:py-12">
        <div className="flex max-w-[460px] flex-col gap-2">
          <h2 id="nl-h" className="m-0 text-2xl font-bold text-gold-light md:text-[30px]">{t(`خصم ${pct} على أول طلب`, `${pct} off your first order`)}</h2>
          <p className="m-0 text-[15px] leading-relaxed text-[#C7CED4] md:text-base">{t("بتسجيل رقمك، العروض والتشكيلات الجديدة هتوصلك أول بأول. مفيش رسايل كتير.", "Sign up with your number and get offers and new collections first. No spam.")}</p>
        </div>
        {state === "done" ? (
          <p role="status" className="m-0 rounded-xl bg-white/10 px-5 py-4 font-semibold">{t("تمام! هيوصلك كود الخصم في رسالة.", "Done! Your discount code is on its way by message.")}</p>
        ) : (
          <form onSubmit={submit} noValidate className="flex w-full flex-[1_1_380px] flex-col gap-1.5 md:max-w-[520px]">
            <label htmlFor="nl-phone" className="text-sm text-[#C7CED4]">{t("رقم الموبايل", "Mobile number")}</label>
            <div className="flex gap-2">
              <input id="nl-phone" type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" placeholder="01X XXXX XXXX" value={phone} onChange={(e) => { setPhone(e.target.value); if (err) setErr(""); }} aria-invalid={!!err} aria-describedby={err ? "nl-err" : undefined} className="box-border h-[52px] min-w-0 flex-1 rounded-full border-0 bg-white px-5 text-base text-text rtl:text-right" />
              <button type="submit" disabled={state === "busy"} className="h-[52px] shrink-0 rounded-full bg-gold-text px-6 font-semibold text-white disabled:opacity-60">{state === "busy" ? t("بنسجّل…", "Saving…") : t("اشتراك", "Subscribe")}</button>
            </div>
            {err && <p id="nl-err" role="alert" className="m-0 text-sm text-[#F2B8A8]">{err}</p>}
          </form>
        )}
      </div>
    </section>
  );
}
