"use client";

import { depositFor } from "@/lib/settings";
import { forgetCustomer, loadCustomer, saveCustomer, type SavedCustomer } from "@/lib/savedCustomer";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { BanknotesIcon, CheckIcon, DevicePhoneMobileIcon, DocumentDuplicateIcon, GiftIcon, LockClosedIcon, ShoppingBagIcon, BuildingLibraryIcon } from "@heroicons/react/24/outline";
import type { Lang, Zone } from "@/lib/types";
import type { AutoOffers, PaymentKind, PaymentMethod, StoreInfo } from "@/lib/settings";
import { formatPrice } from "@/lib/i18n";
import { browserClient } from "@/lib/supabase";
import { totals } from "@/lib/pricing";
import { useCart } from "../cart";
import { CouponBox, Steps, useCoupon } from "./CartView";
import { BTN_P, INPUT, normPhone, PHONE_RE, tr, WRAP } from "./kit";

export const PAY_ICON: Record<PaymentKind, typeof BanknotesIcon> = { cod: BanknotesIcon, instapay: BuildingLibraryIcon, wallet: DevicePhoneMobileIcon };
const PAY_HINT = (lang: Lang): Record<PaymentKind, string> =>
  lang === "ar" ? { cod: "الفحص الأول وبعدين الدفع", instapay: "تحويل فوري من تطبيق البنك", wallet: "فودافون كاش أو أي محفظة" } : { cod: "Check your order, then pay", instapay: "Instant transfer from your bank app", wallet: "Vodafone Cash or any wallet" };

export function CopyButton({ text, lang }: { text: string; lang: Lang }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { void navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); }} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-semibold">
      {done ? <CheckIcon className="size-4 text-ok" /> : <DocumentDuplicateIcon className="size-4" />}{done ? (lang === "ar" ? "اتنسخ" : "Copied") : lang === "ar" ? "نسخ" : "Copy"}
    </button>
  );
}

export function CheckoutView({ lang, zones, offers, store }: { lang: Lang; zones: Zone[]; offers: AutoOffers; store: StoreInfo }) {
  const t = tr(lang);
  const router = useRouter();
  const cart = useCart();
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [saved, setSaved] = useState<SavedCustomer | null>(null);
  const [formKey, setFormKey] = useState(0);
  useEffect(() => {
    const c = loadCustomer();
    if (!c) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this device's storage
    setSaved(c);
    if (zones.some((z) => z.id === c.zoneId)) setZoneId(c.zoneId);
  }, [zones]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const coupon = useCoupon(lang, cart.subtotal);
  const zone = zones.find((z) => z.id === zoneId) ?? null;
  const sum = totals({ subtotal: cart.subtotal, count: cart.count, offers, coupon: coupon.result, zone });
  const methods = store.payments.filter((m) => m.on);
  const fits = (m: PaymentMethod) => !m.max || sum.total <= m.max;
  const [payId, setPayId] = useState(methods.find((m) => fits(m))?.id ?? "");
  const pay = methods.find((m) => m.id === payId && fits(m)) ?? null;
  const deposit = depositFor(pay, sum.total);
  const transfer = methods.filter((m) => m.kind !== "cod" && m.account);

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
    if (!pay) return setServerErr(t("اختيار طريقة الدفع مطلوب", "Choose a payment method"));
    setBusy(true);
    setServerErr(null);
    const payload = {
      p_customer: { name: get("name"), phone: normPhone(get("phone")), email: "", zone_id: zoneId, area: get("area"), address: get("address"), notes: get("notes"), gift_wrap: cart.giftWrap, lang, payment: pay.id },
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
              : m.includes("payment_unavailable") ? t("طريقة الدفع دي مبقتش متاحة. ممكن اختيار طريقة تانية.", "This payment method isn't available any more. Choose another one.")
              : m.includes("cod_blocked") ? t("الدفع عند الاستلام مش متاح للرقم ده. التواصل معانا على واتساب لإكمال الطلب.", "Cash on delivery isn't available for this number. Message us on WhatsApp to continue.")
                : t("حصلت مشكلة ومقدرناش نسجّل الطلب. ممكن المحاولة تاني، ولو المشكلة فضلت: خدمة العملاء على واتساب.", "Something went wrong and we couldn't place your order. Try again, or message us on WhatsApp."),
      );
      setBusy(false);
      return;
    }
    const num = (res.data as { order_number: number }).order_number;
    saveCustomer({ name: get("name"), phone: normPhone(get("phone")), zoneId, area: get("area"), address: get("address") });
    cart.clear();
    const dep = Number((res.data as { deposit?: number }).deposit ?? 0);
    router.push(`/${lang}/order/${num}${pay.kind !== "cod" ? `?pay=${pay.id}` : dep > 0 ? `?dep=${dep}` : ""}`);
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
      <input key={`${id}-${formKey}-${saved ? 1 : 0}`} id={`co-${id}`} name={id} defaultValue={saved ? (saved as unknown as Record<string, string>)[id] ?? "" : ""} type={opts.type ?? "text"} inputMode={opts.mode} autoComplete={opts.auto} dir={opts.ltr ? "ltr" : undefined} placeholder={opts.ph} onBlur={onBlur} onChange={onInput} aria-invalid={!!errs[id]} aria-describedby={errs[id] ? `co-${id}-err` : undefined} className={`${INPUT} ${opts.ltr ? "rtl:text-right" : ""}`} />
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
            {saved && <p className="m-0 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft px-3.5 py-2.5 text-sm"><span>{t(`أهلاً ${saved.name.split(" ")[0]}، بياناتك من آخر طلب جاهزة.`, `Welcome back, ${saved.name.split(" ")[0]}. Your details from last time are filled in.`)}</span><button type="button" onClick={() => { forgetCustomer(); setSaved(null); setFormKey((k) => k + 1); }} className="min-h-9 font-semibold underline underline-offset-2">{t("مش انت؟ امسح البيانات", "Not you? Clear details")}</button></p>}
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
            {!methods.length && <p className="m-0 text-sm text-sale">{t("مفيش طرق دفع متاحة دلوقتي. التواصل معانا على واتساب لإكمال الطلب.", "No payment methods are available right now. Message us on WhatsApp to continue.")}</p>}
            <div role="radiogroup" aria-label={t("طريقة الدفع", "Payment method")} className="flex flex-col gap-2.5">
              {methods.map((m) => {
                const ok = fits(m);
                const on = pay?.id === m.id;
                const Icon = PAY_ICON[m.kind];
                return (
                  <div key={m.id} className={`rounded-xl border-2 transition-colors ${on ? "border-ink bg-soft" : "border-line"} ${ok ? "" : "opacity-60"}`}>
                    <label className="flex min-h-16 cursor-pointer items-center gap-3.5 px-4 py-3">
                      <input type="radio" name="pay" checked={on} disabled={!ok} onChange={() => setPayId(m.id)} className="size-5 accent-ink" />
                      <Icon className="size-6 flex-none" />
                      <span className="flex min-w-0 flex-col">
                        <span className="font-semibold">{m.name[lang]}</span>
                        <span className="text-[13px] text-muted">{ok ? m.note[lang] || PAY_HINT(lang)[m.kind] : t(`متاح للطلبات لحد ${formatPrice(m.max, lang)}`, `Available for orders up to ${formatPrice(m.max, lang)}`)}</span>
                      </span>
                    </label>
                    {on && m.kind === "cod" && deposit > 0 && (
                      <div className="animate-fade-in mx-4 mb-4 flex flex-col gap-2 rounded-lg bg-white p-3.5 text-sm">
                        <b className="text-[15px]">{t(`عربون ${m.deposit?.percent}% لتأكيد الطلب`, `${m.deposit?.percent}% deposit to confirm the order`)}</b>
                        <span className="text-body">{t(`بيتحوّل ${formatPrice(deposit, lang)} دلوقتي، والباقي ${formatPrice(sum.total - deposit, lang)} عند الاستلام. الطلب بيتجهّز بعد ما العربون يوصل.`, `Transfer ${formatPrice(deposit, lang)} now and pay the remaining ${formatPrice(sum.total - deposit, lang)} on delivery. We prepare the order once the deposit arrives.`)}</span>
                        {transfer.length > 0 && <span className="text-[13px] text-muted">{t("التحويل على: ", "Transfer by: ")}{transfer.map((x) => x.name[lang]).join(" · ")} — {t("التفاصيل بتظهر بعد تأكيد الطلب.", "details show after you place the order.")}</span>}
                      </div>
                    )}
                    {on && m.kind !== "cod" && m.account && (
                      <div className="animate-fade-in mx-4 mb-4 flex flex-col gap-2 rounded-lg bg-white p-3.5 text-sm">
                        <span className="text-muted">{m.kind === "instapay" ? t("التحويل على InstaPay لـ", "Transfer on InstaPay to") : t("التحويل على رقم المحفظة", "Transfer to the wallet number")}</span>
                        <span className="flex items-center justify-between gap-2"><b className="text-base" dir="ltr">{m.account}</b><CopyButton text={m.account} lang={lang} /></span>
                        {m.holder && <span className="text-muted">{t("باسم: ", "Name: ")}{m.holder}</span>}
                        {m.kind === "instapay" && m.link && <span className="text-[13px] font-semibold text-[#5B2A9D]">{t("بعد تأكيد الطلب هيظهر زرار يفتح تطبيق InstaPay على طول.", "After you place the order, a button will open the InstaPay app directly.")}</span>}
                        <span className="text-[13px] text-muted">{t("بعد تأكيد الطلب، صورة التحويل بتتبعت على واتساب، والطلب بيتجهّز بعد مراجعتها.", "After placing the order, send the transfer screenshot on WhatsApp; we prepare the order once it's checked.")}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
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
            {deposit > 0 && <>
              <div className="flex justify-between font-semibold text-[#5B2A9D]"><dt>{t("العربون دلوقتي", "Deposit now")}</dt><dd className="m-0">{formatPrice(deposit, lang)}</dd></div>
              <div className="flex justify-between text-body"><dt>{t("الباقي عند الاستلام", "Rest on delivery")}</dt><dd className="m-0">{formatPrice(sum.total - deposit, lang)}</dd></div>
            </>}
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
