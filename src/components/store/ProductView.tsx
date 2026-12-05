"use client";

import { loadCustomer } from "@/lib/savedCustomer";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowUturnLeftIcon, BanknotesIcon, CheckIcon, HeartIcon, MinusIcon, PlusIcon, TruckIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { HeartIcon as HeartSolid, StarIcon } from "@heroicons/react/24/solid";
import type { Lang, Product, Variant } from "@/lib/types";
import { pick } from "@/lib/types";
import { formatPrice } from "@/lib/i18n";
import { browserClient, imageUrl } from "@/lib/supabase";
import { useCart } from "../cart";
import { useToast, useWishlist } from "./providers";
import { colorsOf, lineFrom, priceOf, type Rating } from "./ProductCard";
import { BTN_P, BTN_S, INPUT, tr } from "./kit";

export function ProductView({ lang, product: p, rating, catName, returnDays }: { lang: Lang; product: Product; rating: Rating; catName: string | null; returnDays: number }) {
  const t = tr(lang);
  const router = useRouter();
  const cart = useCart();
  const wish = useWishlist();
  const toast = useToast();
  const name = pick(p, "name", lang);
  const badge = lang === "ar" ? p.badge_ar : p.badge_en;
  const colors = useMemo(() => colorsOf(p), [p]);
  const variants = useMemo(() => p.variants ?? [], [p]);
  const sizes = useMemo(() => {
    const m = new Map<string, Variant>();
    variants.forEach((v) => !m.has(v.size_en) && m.set(v.size_en, v));
    return [...m.values()];
  }, [variants]);
  const firstAvail = variants.find((v) => v.stock > 0) ?? variants[0];
  const [color, setColor] = useState(firstAvail?.color_hex ?? colors[0]?.color_hex);
  const [size, setSize] = useState<string | null>(sizes.length === 1 ? sizes[0].size_en : null);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  const [guide, setGuide] = useState(false);

  const variant = variants.find((v) => v.color_hex === color && v.size_en === size) ?? null;
  const price = priceOf(p, variant);
  const onSale = !!p.compare_price && p.compare_price > price;
  const images = (p.images ?? []).map((x) => imageUrl(x)).filter(Boolean) as string[];
  const colorV = colors.find((c) => c.color_hex === color);
  const max = variant ? Math.min(variant.stock, 20) : 20;
  const fav = wish.has(p.slug);

  function pickColor(hex: string) {
    setColor(hex);
    const idx = colors.findIndex((c) => c.color_hex === hex);
    if (images[idx]) setImg(idx);
    if (size && !variants.some((v) => v.color_hex === hex && v.size_en === size && v.stock > 0)) setSize(null);
  }

  function add(buy: boolean) {
    if (!variant) {
      setErr(t("اختيار المقاس مطلوب الأول", "Choose a size first"));
      document.getElementById("size-group")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (variant.stock < 1) return;
    cart.add(lineFrom(p, variant, qty));
    if (buy) return router.push(`/${lang}/checkout`);
    toast.show({ text: t(`اتضاف للسلة: ${name} · ${variant.size_ar}`, `Added to cart: ${name} · ${variant.size_en}`), href: `/${lang}/cart`, hrefLabel: t("عرض السلة", "View cart") });
  }

  const desc = pick(p, "desc", lang);
  const material = pick(p, "material", lang);
  const acc = [
    { h: t("تفاصيل المنتج", "Product details"), body: <>{desc && <p className="m-0 mb-3 leading-relaxed">{desc}</p>}{material && <p className="m-0"><b>{t("الخامة: ", "Material: ")}</b>{material}</p>}</> },
    { h: t("العناية والغسيل", "Care and washing"), body: <ul className="m-0 flex list-disc flex-col gap-1.5 ps-5"><li>{t("غسيل على 40 درجة بألوان مشابهة", "Wash at 40°C with similar colours")}</li><li>{t("من غير مبيّض", "Do not bleach")}</li><li>{t("كيّ على حرارة متوسطة", "Iron on medium heat")}</li></ul> },
    { h: t("التوصيل والإرجاع", "Delivery and returns"), body: <p className="m-0 leading-relaxed">{t(`التوصيل خلال 24–48 ساعة في القاهرة والجيزة، و3–5 أيام لباقي المحافظات. والإرجاع متاح خلال ${returnDays} يوم لو المنتج في تغليفه الأصلي.`, `Delivery in 24–48 hours in Cairo and Giza, 3–5 days elsewhere. Returns within ${returnDays} days in original packaging.`)}</p> },
  ];

  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
      {/* gallery */}
      <div className="flex flex-col gap-3 md:sticky md:top-6">
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-soft">
          {images[img] && <Image key={images[img]} src={images[img]} alt={name} fill priority sizes="(min-width: 768px) 620px, 100vw" className="animate-fade-in object-cover" />}
          {badge && <span className="absolute start-3.5 top-3.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold">{badge}</span>}
          <button type="button" onClick={() => { const a = wish.toggle(p.slug); toast.show({ text: a ? t("اتحفظ في المفضلة", "Saved to wishlist") : t("اتشال من المفضلة", "Removed from wishlist") }); }} aria-pressed={fav} aria-label={fav ? t("إزالة من المفضلة", "Remove from wishlist") : t("إضافة للمفضلة", "Add to wishlist")} className="absolute end-3 top-3 flex size-11 items-center justify-center rounded-full bg-white">
            {fav ? <HeartSolid className="size-5 text-sale" /> : <HeartIcon className="size-5" />}
          </button>
        </div>
        {images.length > 1 && (
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto md:grid md:grid-cols-4">
            {images.map((src, i) => (
              <button key={src + i} type="button" onClick={() => setImg(i)} aria-label={t(`صورة ${i + 1}`, `Image ${i + 1}`)} aria-current={i === img} className={`relative aspect-square w-20 flex-none overflow-hidden rounded-xl md:w-auto ${i === img ? "ring-2 ring-text ring-offset-2" : ""}`}>
                <Image src={src} alt="" fill sizes="150px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* buy box */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          {catName && <span className="text-sm text-muted">{catName}{material ? ` · ${material}` : ""}</span>}
          <h1 className="m-0 text-[26px] leading-tight font-bold md:text-[34px]">{name}</h1>
          {rating && rating.n > 0 && (
            <a href="#reviews" className="flex w-fit items-center gap-1.5 text-sm text-muted">
              <span className="flex text-gold" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <StarIcon key={i} className={`size-4 ${i < Math.round(rating.avg) ? "" : "text-line-2"}`} />)}</span>{rating.avg.toFixed(1)} · {t(`${rating.n} تقييم`, `${rating.n} reviews`)}
            </a>
          )}
        </div>
        <div className="flex flex-wrap items-baseline gap-3">
          <span className={`text-[26px] font-bold md:text-[28px] ${onSale ? "text-sale" : ""}`}>{formatPrice(price, lang)}</span>
          {onSale && <s className="text-base text-muted">{formatPrice(p.compare_price!, lang)}</s>}
          <span className="text-sm text-muted">{t("شامل الضريبة · التوصيل بيتحسب في الخطوة الجاية", "Tax included · Delivery calculated at checkout")}</span>
        </div>
        {desc && <p className="m-0 line-clamp-3 leading-relaxed text-body">{desc}</p>}

        {colors.length > 0 && (
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-3 text-[15px] font-semibold">{t("اللون: ", "Colour: ")}<span className="font-normal text-muted">{colorV ? (lang === "ar" ? colorV.color_ar : colorV.color_en) : ""}</span></legend>
            <div className="flex flex-wrap gap-3">
              {colors.map((c) => {
                const on = c.color_hex === color;
                const out = !variants.some((v) => v.color_hex === c.color_hex && v.stock > 0);
                return (
                  <button key={c.color_hex} type="button" aria-pressed={on} aria-label={(lang === "ar" ? c.color_ar : c.color_en) + (out ? t(" — خلصان", " — sold out") : "")} title={lang === "ar" ? c.color_ar : c.color_en} onClick={() => pickColor(c.color_hex)} className={`relative size-11 rounded-full ${out ? "opacity-40" : ""}`} style={{ background: c.color_hex, border: on ? "3px solid #fff" : "1px solid #E7E3DC", boxShadow: on ? "0 0 0 2px #1C1C1C" : undefined }} />
                );
              })}
            </div>
          </fieldset>
        )}

        {sizes.length > 0 && (
          <fieldset id="size-group" className="m-0 border-0 p-0" aria-describedby={err ? "size-err" : undefined}>
            <legend className="mb-3 text-[15px] font-semibold">{t("المقاس", "Size")}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {sizes.map((s) => {
                const v = variants.find((x) => x.color_hex === color && x.size_en === s.size_en);
                const out = !v || v.stock < 1;
                const on = size === s.size_en;
                return (
                  <button key={s.size_en} type="button" aria-pressed={on} disabled={out} onClick={() => { setSize(s.size_en); setErr(""); setQty(1); }} className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border-[1.5px] px-2 transition-colors disabled:cursor-not-allowed disabled:border-dashed disabled:text-[#A8A8A8] ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-line-2"}`}>
                    <span className={`text-[15px] font-semibold ${out ? "line-through" : ""}`}>{lang === "ar" ? s.size_ar : s.size_en}</span>
                    {s.dims && <span className={`text-xs ${on ? "text-white/80" : "text-muted"}`} dir="ltr">{s.dims} cm</span>}
                  </button>
                );
              })}
            </div>
            {err && <p id="size-err" role="alert" className="m-0 mt-2 text-sm font-medium text-sale">{err}</p>}
            <button type="button" onClick={() => setGuide(true)} className="mt-3 min-h-11 text-sm font-semibold text-gold-text underline underline-offset-4">{t("المقاس مش واضح؟ جدول المقاسات", "Not sure about the size? Size guide")}</button>
          </fieldset>
        )}

        <p aria-live="polite" className={`m-0 flex items-center gap-2 text-sm font-semibold ${variant ? (variant.stock > 0 ? "text-ok" : "text-sale") : "text-muted"}`}>
          {variant ? (
            variant.stock > 0 ? (
              <><CheckIcon className="size-4" />{variant.stock <= 3 ? t(`فاضل ${variant.stock} بس`, `Only ${variant.stock} left`) : t("متوفر", "In stock")} · {lang === "ar" ? variant.size_ar : variant.size_en}{variant.dims ? ` · ${variant.dims} ${t("سم", "cm")}` : ""}</>
            ) : t("المقاس ده خلصان في اللون ده", "This size is sold out in this colour")
          ) : t("التوفّر بيظهر بعد اختيار المقاس", "Choose a size to see availability")}
        </p>

        <div className="flex gap-3">
          <div className="flex h-[52px] flex-none items-center rounded-full border-[1.5px] border-line">
            <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1} aria-label={t("تقليل الكمية", "Decrease quantity")} className="flex size-12 items-center justify-center disabled:opacity-35"><MinusIcon className="size-4" /></button>
            <span className="w-8 text-center font-semibold" aria-live="polite" aria-label={t(`الكمية ${qty}`, `Quantity ${qty}`)}>{qty}</span>
            <button type="button" onClick={() => setQty(Math.min(max, qty + 1))} disabled={qty >= max} aria-label={t("زيادة الكمية", "Increase quantity")} className="flex size-12 items-center justify-center disabled:opacity-35"><PlusIcon className="size-4" /></button>
          </div>
          <button type="button" onClick={() => add(false)} disabled={!!variant && variant.stock < 1} className={`${BTN_P} flex-1`}>{t("إضافة للسلة", "Add to cart")}</button>
        </div>
        <button type="button" onClick={() => add(true)} disabled={!!variant && variant.stock < 1} className={`${BTN_S} -mt-2 w-full`}>{t("شراء دلوقتي", "Buy now")}</button>

        <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
          {[[TruckIcon, t("توصيل 24–48 ساعة", "24–48h delivery")], [BanknotesIcon, t("الدفع عند الاستلام", "Cash on delivery")], [ArrowUturnLeftIcon, t(`إرجاع ${returnDays} يوم`, `${returnDays}-day returns`)]].map(([Icon, l]) => {
            const I = Icon as typeof TruckIcon;
            return <li key={l as string} className="flex flex-col items-center gap-1.5 rounded-xl bg-soft px-2 py-3 text-center text-[13px] font-semibold"><I className="size-5" />{l as string}</li>;
          })}
        </ul>

        <div className="border-t border-line">
          {acc.map((a, i) => (
            <div key={a.h} className="border-b border-line">
              <h2 className="m-0">
                <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex min-h-14 w-full items-center justify-between text-start text-base font-semibold">
                  {a.h}{open === i ? <MinusIcon className="size-5" /> : <PlusIcon className="size-5" />}
                </button>
              </h2>
              {open === i && <div className="animate-fade-in pb-5 text-[15px] text-body">{a.body}</div>}
            </div>
          ))}
        </div>
      </div>

      {guide && <SizeGuideModal lang={lang} onClose={() => setGuide(false)} />}
    </div>
  );
}

export const SIZE_ROWS: [string, string, string, string, string, string][] = [
  ["سنجل", "Single", "120×200", "160×220", "120×200", "2× 50×70"],
  ["دبل", "Double", "160×200", "200×220", "160×200", "4× 50×70"],
  ["كينج", "King", "180×200", "240×260", "180×200", "4× 50×70"],
  ["سوبر كينج", "Super King", "200×200", "260×260", "200×200", "4× 50×70"],
];

export function SizeTable({ lang }: { lang: Lang }) {
  const t = tr(lang);
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[560px] border-collapse text-start text-[15px]">
        <thead className="bg-soft">
          <tr>{[t("المقاس", "Size"), t("المرتبة", "Mattress"), t("كفر اللحاف", "Duvet cover"), t("الملاية", "Sheet"), t("كفرات المخدات", "Pillowcases")].map((h) => <th key={h} scope="col" className="px-4 py-3.5 text-start font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {SIZE_ROWS.map(([ar, en, ...cells]) => (
            <tr key={en} className="border-t border-line">
              <th scope="row" className="px-4 py-3.5 text-start font-semibold">{lang === "ar" ? ar : en}</th>
              {cells.map((c, i) => <td key={i} className="px-4 py-3.5" dir="ltr" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SizeGuideModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = tr(lang);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-labelledby="sg-h" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <button type="button" tabIndex={-1} aria-label={t("إغلاق", "Close")} onClick={onClose} className="animate-fade-in absolute inset-0 bg-black/40" />
      <div className="animate-slide-up relative flex max-h-[90dvh] w-full max-w-[720px] flex-col gap-4 overflow-y-auto rounded-t-2xl bg-white p-5 md:rounded-2xl md:p-7">
        <div className="flex items-center justify-between">
          <h2 id="sg-h" className="m-0 text-xl font-bold">{t("جدول المقاسات", "Size guide")}</h2>
          <button type="button" autoFocus onClick={onClose} aria-label={t("إغلاق جدول المقاسات", "Close size guide")} className="flex size-11 items-center justify-center rounded-full hover:bg-soft"><XMarkIcon className="size-6" /></button>
        </div>
        <SizeTable lang={lang} />
        <p className="m-0 text-sm text-muted">{t("كل المقاسات بالسنتيمتر · الملاية بتناسب مراتب لحد 30 سم ارتفاع", "All sizes in centimetres · Fitted sheets suit mattresses up to 30 cm deep")}</p>
      </div>
    </div>
  );
}

export function ReviewForm({ lang, productId }: { lang: Lang; productId: string }) {
  const t = tr(lang);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [pre, setPre] = useState({ order: "", phone: "" });
  // arriving from the thank-you WhatsApp message: ?review=<order number> opens the form, filled in
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("review");
    if (!q || !/^\d{1,10}$/.test(q)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address
    setPre({ order: q, phone: loadCustomer()?.phone ?? "" });
    setOpen(true);
    setTimeout(() => document.getElementById("review-form")?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const body = String(f.get("body") ?? "").trim();
    const city = String(f.get("city") ?? "").trim();
    const order = String(f.get("order") ?? "").replace(/\D/g, "");
    const phone = String(f.get("phone") ?? "").replace(/\s/g, "");
    const er: Record<string, string> = {};
    if (!order) er.order = t("رقم الطلب مطلوب", "Enter your order number");
    if (!/^01[0125][0-9]{8}$/.test(phone)) er.phone = t("رقم الموبايل اللي طلبت بيه (11 رقم)", "The mobile number you ordered with (11 digits)");
    if (!rating) er.rating = t("عدد النجوم مطلوب", "Choose a star rating");
    if (name.length < 2) er.name = t("الاسم مطلوب", "Enter your name");
    if (body.length < 5) er.body = t("الرأي لازم يكون سطر على الأقل", "Write at least a short sentence");
    setErrs(er);
    if (Object.keys(er).length) return;
    setState("busy");
    const { error } = await browserClient().rpc("submit_review", { p_order: Number(order), p_phone: phone, p_product: productId, p_name: name, p_city: city || null, p_rating: rating, p_body: body });
    if (error) {
      setState("idle");
      const m = error.message;
      return setErrs({ form: m.includes("order_not_found") ? t("مش لاقيين طلب بالرقم والموبايل دول. اتأكد من رقم الطلب اللي في رسالة التأكيد.", "We couldn't find an order with that number and mobile. Check the number in your confirmation message.")
        : m.includes("not_in_order") ? t("المنتج ده مش في الطلب ده. التقييم متاح بس للي اشترى المنتج.", "This product isn't in that order. Only customers who bought it can review it.")
        : m.includes("already_reviewed") ? t("اتبعت تقييم للمنتج ده من الطلب ده قبل كده. شكراً!", "A review for this product from that order was already sent. Thank you!")
        : m.includes("order_cancelled") ? t("الطلب ده اتلغى، فمينفعش يتقيّم.", "That order was cancelled, so it can't be reviewed.")
        : t("مقدرناش نبعت تقييمك دلوقتي. ممكن المحاولة تاني بعد شوية.", "We couldn't send your review right now. Please try again shortly.") });
    }
    setState("done");
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={BTN_S}>{t("اشتريت المنتج ده؟ اكتب تقييم", "Bought this? Write a review")}</button>;
  if (state === "done") return <p role="status" className="m-0 rounded-xl bg-ok-bg px-5 py-4 font-semibold text-ok">{t("شكراً! تقييمك هيظهر بعد المراجعة.", "Thank you! Your review will appear after it's checked.")}</p>;
  return (
    <form id="review-form" onSubmit={submit} noValidate className="flex w-full max-w-[560px] flex-col gap-4 rounded-2xl border border-line p-5">
      <fieldset className="m-0 border-0 p-0" aria-describedby={errs.rating ? "rv-r" : undefined}>
        <legend className="mb-2 text-[15px] font-semibold">{t("تقييمك", "Your rating")}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-pressed={rating === n} aria-label={t(`${n} من 5`, `${n} out of 5`)} onClick={() => setRating(n)} className="flex size-11 items-center justify-center">
              <StarIcon className={`size-7 ${n <= rating ? "text-gold" : "text-line-2"}`} />
            </button>
          ))}
        </div>
        {errs.rating && <p id="rv-r" className="m-0 text-sm text-sale">{errs.rating}</p>}
      </fieldset>
      <p className="m-0 text-sm text-muted">{t("التقييم للي اشترى المنتج بس. اكتب رقم الطلب والموبايل اللي طلبت بيه.", "Reviews are for customers who bought this product. Enter your order number and the mobile you ordered with.")}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">{t("رقم الطلب", "Order number")}<input name="order" defaultValue={pre.order} inputMode="numeric" placeholder="1048" dir="ltr" aria-invalid={!!errs.order} className={INPUT} />{errs.order && <span className="text-sale">{errs.order}</span>}</label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">{t("الموبايل", "Mobile")}<input name="phone" defaultValue={pre.phone} type="tel" inputMode="numeric" autoComplete="tel" placeholder="01X XXXX XXXX" dir="ltr" aria-invalid={!!errs.phone} className={INPUT} />{errs.phone && <span className="text-sale">{errs.phone}</span>}</label>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">{t("الاسم", "Name")}<input name="name" autoComplete="name" aria-invalid={!!errs.name} className={INPUT} />{errs.name && <span className="text-sale">{errs.name}</span>}</label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">{t("المدينة (اختياري)", "City (optional)")}<input name="city" autoComplete="address-level2" className={INPUT} /></label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">{t("رأيك", "Your review")}<textarea name="body" rows={4} maxLength={1000} aria-invalid={!!errs.body} className={`${INPUT} h-auto py-3`} />{errs.body && <span className="text-sale">{errs.body}</span>}</label>
      {errs.form && <p role="alert" className="m-0 rounded-lg bg-[#F8E3DD] p-3 text-sm text-[#8E3420]">{errs.form}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={state === "busy"} className={BTN_P}>{state === "busy" ? t("بنبعت…", "Sending…") : t("ابعت التقييم", "Send review")}</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-[52px] px-4 font-semibold underline underline-offset-4">{t("إلغاء", "Cancel")}</button>
      </div>
    </form>
  );
}

