"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BanknotesIcon, GiftIcon, LockClosedIcon, ShoppingBagIcon } from "@heroicons/react/24/outline";
import type { Lang, Zone } from "@/lib/types";
import type { AutoOffers, StoreInfo } from "@/lib/settings";
import { formatPrice } from "@/lib/i18n";
import { browserClient } from "@/lib/supabase";
import { totals } from "@/lib/pricing";
import { useCart } from "../cart";
import { CouponBox, Steps, useCoupon } from "./CartView";
import { BTN_P, INPUT, normPhone, PHONE_RE, tr, WRAP } from "./kit";

export function CheckoutView({ lang, zones, offers, store }: { lang: Lang; zones: Zone[]; offers: AutoOffers; store: StoreInfo }) {
  const t = tr(lang);
  const router = useRouter();
  const cart = useCart();
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const coupon = useCoupon(lang, cart.subtotal);
  const zone = zones.find((z) => z.id === zoneId) ?? null;
  const sum = totals({ subtotal: cart.subtotal, count: cart.count, offers, coupon: coupon.result, zone });
  const codAllowed = store.codOn && sum.total <= store.codMax;

  const validate = (id: string, v: string): string => {
    if (id === "name") return v.trim().length < 3 ? t("الاسم بالكامل مطلوب", "Enter your full name") : "";
    if (id === "phone") return PHONE_RE.test(normPhone(v)) ? "" : t("رقم الموبايل لازم يكون مصري من 11 رقم، يبدأ بـ 01", "Enter an 11-digit Egyptian mobile number starting with 01");
    if (id === "area") return v.trim().length < 2 ? t("المنطقة مطلوبة", "Enter your area") : "";
    if (id === "address") return v.trim().length < 6 ? t("العنوان مطلوب بالتفصيل: الشارع ورقم العمارة", "Enter the full address: street and building number") : "";
    return "";
  };
  const onBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const m = validate(e.target.name, e.target.value);
    setErrs((x) => ({ ...x, [e.target.name]: m }));
  };
  const onInput = (e: React.ChangeEvent<HTMLInputElement>) => { if (errs[e.target.name]) setErrs((x) => ({ ...x, [e.target.name]: "" })); };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const er: Record<string, string> = {};
    for (const k of ["name", "phone", "area", "address"]) { const m = validate(k, get(k)); if (m) er[k] = m; }
    if (!zoneId) er.zone = t("المحافظة مطلوبة", "Choose a governorate");
    setErrs(er);
    const first = Object.keys(er).find((k) => er[k]);
    if (first) return document.getElementById(`co-${first}`)?.focus();
    if (!codAllowed) return setServerErr(t("الدفع عند الاستلام مش متاح للطلب ده. التواصل معانا على واتساب لإكمال الطلب.", "Cash on delivery isn't available for this order. Message us on WhatsApp to continue."));
    setBusy(true);
    setServerErr(null);
    const payload = {
      p_customer: { name: get("name"), phone: normPhone(get("phone")), email: "", zone_id: zoneId, area: get("area"), address: get("address"), notes: get("notes"), gift_wrap: cart.giftWrap, lang },
      p_items: cart.lines.map((l) => ({ variant_id: l.variantId, qty: l.qty })),
    };
    const sb = browserClient();
    let res = await sb.rpc("place_order_v2", { ...payload, p_coupon: cart.coupon });
    // before the new database function is installed, fall back to the original one
    if (res.error && /place_order_v2|function|PGRST202/i.test(res.error.message + (res.error.code ?? ""))) res = await sb.rpc("place_order", payload);
    if (res.error) {
      const m = res.error.message ?? "";
      setServerErr(
        m.includes("out_of_stock") ? t("في منتج في السلة الكمية المطلوبة منه مش متوفرة دلوقتي. ممكن تقليل الكمية أو تغيير المقاس.", "An item in your cart isn't available in that quantity any more. Lower the quantity or change the size.")
          : m.includes("product_unavailable") ? t("في منتج في السلة مبقاش متاح. بعد إزالته من السلة يكمل الطلب عادي.", "An item in your cart is no longer available. Remove it and continue.")
            : m.includes("invalid_phone") ? t("رقم الموبايل مش صحيح", "The mobile number isn't valid")
              : m.includes("cod_blocked") ? t("الدفع عند الاستلام مش متاح للرقم ده. التواصل معانا على واتساب لإكمال الطلب.", "Cash on delivery isn't available for this number. Message us on WhatsApp to continue.")
                : t("حصلت مشكلة ومقدرناش نسجّل الطلب. ممكن المحاولة تاني، ولو المشكلة فضلت: خدمة العملاء على واتساب.", "Something went wrong and we couldn't place your order. Try again, or message us on WhatsApp."),
      );
      setBusy(false);
      return;
    }
    const num = (res.data as { order_number: number }).order_number;
    cart.clear();
    router.push(`/${lang}/order/${num}`);
  }

  if (cart.ready && !cart.lines.length)
    return (
      <div className={`${WRAP} flex flex-col items-center gap-5 py-20 text-center`}>
        <span className="flex size-20 items-center justify-center rounded-full bg-soft"><ShoppingBagIcon className="size-9" /></span>
        <h1 className="m-0 text-2xl font-bold">{t("السلة فاضية", "Your cart is empty")}</h1>
        <Link href={`/${lang}/shop`} className={BTN_P}>{t("التسوّق", "Start shopping")}</Link>
      </div>
    );

  const field = (id: string, label: string, opts: { type?: string; auto?: string; ltr?: boolean; ph?: string; span?: boolean; mode?: "numeric" | "text" } = {}) => (
    <label htmlFor={`co-${id}`} className={`flex flex-col gap-1.5 text-sm font-semibold ${opts.span ? "sm:col-span-2" : ""}`}>
      {label}
      <input id={`co-${id}`} name={id} type={opts.type ?? "text"} inputMode={opts.mode} autoComplete={opts.auto} dir={opts.ltr ? "ltr" : undefined} placeholder={opts.ph} onBlur={onBlur} onChange={onInput} aria-invalid={!!errs[id]} aria-describedby={errs[id] ? `co-${id}-err` : undefined} className={`${INPUT} ${opts.ltr ? "rtl:text-right" : ""}`} />
      {errs[id] && <span id={`co-${id}-err`} className="animate-slide-up text-[13px] font-medium text-sale">{errs[id]}</span>}
    </label>
  );
  const card = "m-0 flex min-w-0 flex-col gap-4 rounded-2xl border border-line p-5 md:p-6";
  const legend = "float-start mb-1 w-full text-xl font-bold";

  return (
    <div className={`${WRAP} pt-5 md:pt-6`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="m-0 text-[28px] font-bold md:text-[38px]">{t("إتمام الطلب", "Checkout")}</h1>
        <Steps lang={lang} step={2} />
      </div>
      <form onSubmit={submit} noValidate className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <fieldset className={card}>
            <legend className={legend}>{t("بياناتك", "Your details")}</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {field("name", t("الاسم بالكامل", "Full name"), { auto: "name" })}
              {field("phone", t("رقم الموبايل", "Mobile number"), { type: "tel", auto: "tel", ltr: true, ph: "01X XXXX XXXX", mode: "numeric" })}
            </div>
          </fieldset>
          <fieldset className={card}>
            <legend className={legend}>{t("عنوان التوصيل", "Delivery address")}</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label htmlFor="co-zone" className="flex flex-col gap-1.5 text-sm font-semibold">
                {t("المحافظة", "Governorate")}
                <select id="co-zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)} aria-invalid={!!errs.zone} className={INPUT}>
                  {!zones.length && <option value="">{t("مفيش مناطق توصيل متاحة", "No delivery areas available")}</option>}
                  {zones.map((z) => <option key={z.id} value={z.id}>{lang === "ar" ? z.name_ar : z.name_en} — {Number(z.fee) ? formatPrice(Number(z.fee), lang) : t("مجاني", "Free")}</option>)}
                </select>
                {zone?.free_over != null && <span className="text-[13px] font-normal text-muted">{t(`مجاني للطلبات فوق ${formatPrice(Number(zone.free_over), lang)}`, `Free for orders over ${formatPrice(Number(zone.free_over), lang)}`)}</span>}
              </label>
              {field("area", t("المنطقة", "Area"), { auto: "address-level2" })}
              {field("address", t("الشارع، رقم العمارة، الدور، الشقة", "Street, building, floor, flat"), { auto: "street-address", span: true })}
              <label htmlFor="co-notes" className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
                {t("ملاحظات للمندوب (اختياري)", "Notes for the courier (optional)")}
                <textarea id="co-notes" name="notes" rows={2} maxLength={500} className={`${INPUT} h-auto py-3`} />
              </label>
            </div>
          </fieldset>
          <fieldset className={card}>
            <legend className={legend}>{t("طريقة الدفع", "Payment method")}</legend>
            <label className={`flex min-h-16 items-center gap-3.5 rounded-xl border-2 px-4 ${codAllowed ? "border-ink bg-soft" : "border-line opacity-60"}`}>
              <input type="radio" name="pay" defaultChecked disabled={!codAllowed} className="size-5 accent-ink" />
              <BanknotesIcon className="size-6" />
              <span className="flex flex-col"><span className="font-semibold">{t("الدفع عند الاستلام", "Cash on delivery")}</span><span className="text-[13px] text-muted">{codAllowed ? t("الفحص الأول وبعدين الدفع", "Check your order, then pay") : t(`متاح للطلبات لحد ${formatPrice(store.codMax, lang)}`, `Available for orders up to ${formatPrice(store.codMax, lang)}`)}</span></span>
            </label>
            <p className="m-0 text-sm text-muted">{t("الدفع بالكارت والتقسيط قريباً.", "Card payments and instalments coming soon.")}</p>
          </fieldset>
        </div>

        <aside aria-labelledby="co-sum" className="flex flex-col gap-4 rounded-2xl border border-line p-5 md:p-6 lg:sticky lg:top-6">
          <h2 id="co-sum" className="m-0 text-xl font-bold">{t("طلبك", "Your order")}</h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {cart.lines.map((l) => (
              <li key={l.variantId} className="flex items-center gap-3">
                <span className="relative size-14 flex-none overflow-hidden rounded-lg bg-soft">{l.image && <Image src={l.image} alt="" fill sizes="56px" className="object-cover" />}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold">{lang === "ar" ? l.name_ar : l.name_en}</span>
                  <span className="text-[13px] text-muted">{lang === "ar" ? l.label_ar : l.label_en} · {t("الكمية", "Qty")} {l.qty}</span>
                </span>
                <span className="text-[15px] font-semibold">{formatPrice(l.price * l.qty, lang)}</span>
              </li>
            ))}
          </ul>
          <Link href={`/${lang}/cart`} className="w-fit text-sm font-semibold underline underline-offset-4">{t("تعديل السلة", "Edit cart")}</Link>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <input type="checkbox" checked={cart.giftWrap} onChange={(e) => cart.setGiftWrap(e.target.checked)} className="size-5 accent-ink" />
            <GiftIcon className="size-5" />{t("تغليف هدية ", "Gift wrapping ")}<span className="text-muted">{t("(مجاناً)", "(free)")}</span>
          </label>
          <CouponBox lang={lang} coupon={coupon} />
          <dl className="m-0 flex flex-col gap-2.5 border-t border-line pt-4 text-[15px]">
            <div className="flex justify-between"><dt>{t("المجموع", "Subtotal")}</dt><dd className="m-0">{formatPrice(cart.subtotal, lang)}</dd></div>
            {sum.discount > 0 && <div className="flex justify-between text-ok"><dt>{t("الخصم", "Discount")}</dt><dd className="m-0">−{formatPrice(sum.discount, lang)}</dd></div>}
            <div className="flex justify-between"><dt>{t("التوصيل", "Delivery")}</dt><dd className={`m-0 ${sum.shipping === 0 ? "font-semibold text-ok" : ""}`}>{sum.shipping === null ? "—" : sum.shipping === 0 ? t("مجاني", "Free") : formatPrice(sum.shipping, lang)}</dd></div>
            <div className="flex justify-between border-t border-line pt-3 text-lg font-bold"><dt>{t("الإجمالي", "Total")}</dt><dd className="m-0">{formatPrice(sum.total, lang)}</dd></div>
          </dl>
          {serverErr && <p role="alert" className="animate-slide-up m-0 rounded-xl bg-[#F8E3DD] p-3.5 text-sm font-medium text-[#8E3420]">{serverErr}</p>}
          <button type="submit" disabled={busy || !cart.ready} className={`${BTN_P} w-full`}>
            {busy ? <span aria-hidden="true" className="size-5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <LockClosedIcon className="size-[18px]" />}
            {busy ? t("بنسجّل طلبك…", "Placing your order…") : t("تأكيد الطلب", "Place order")}
          </button>
          <p className="m-0 text-center text-xs text-muted">{t("تأكيد الطلب معناه الموافقة على ", "Placing the order means you agree to the ")}<Link href={`/${lang}/help#returns`} className="underline">{t("الشروط وسياسة الإرجاع", "terms and returns policy")}</Link>.</p>
        </aside>
      </form>
    </div>
  );
}
