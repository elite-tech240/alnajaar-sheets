"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUturnLeftIcon, BanknotesIcon, CheckIcon, GiftIcon, HeartIcon, LockClosedIcon, MinusIcon, PlusIcon, ShoppingBagIcon, TrashIcon, TruckIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import type { Lang, Product, Variant } from "@/lib/types";
import type { AutoOffers } from "@/lib/settings";
import { formatPrice } from "@/lib/i18n";
import { browserClient } from "@/lib/supabase";
import { totals, type CouponResult } from "@/lib/pricing";
import { useCart, type CartLine } from "../cart";
import { useToast, useWishlist } from "./providers";
import { ProductCard, colorsOf, lineFrom, type Rating } from "./ProductCard";
import { BTN_P, H2, INPUT, tr, WRAP } from "./kit";

export function Steps({ lang, step }: { lang: Lang; step: 1 | 2 | 3 }) {
  const t = tr(lang);
  const items = [t("السلة", "Cart"), t("البيانات والدفع", "Details & payment"), t("التأكيد", "Confirmation")];
  const num = (i: number) => (lang === "ar" ? (i + 1).toLocaleString("ar-EG") : String(i + 1));
  return (
    <ol aria-label={t("خطوات الطلب", "Checkout steps")} className="m-0 flex list-none items-center gap-2 p-0 text-sm">
      {items.map((l, i) => {
        const cur = i + 1 === step;
        const done = i + 1 < step;
        return (
          <li key={l} aria-current={cur ? "step" : undefined} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true" className="h-px w-4 bg-line-2 md:w-6" />}
            <span className={`flex size-7 items-center justify-center rounded-full text-[13px] font-bold ${cur ? "bg-ink text-white" : done ? "bg-ok text-white" : "border border-line-2 text-muted"}`}>{done ? <CheckIcon className="size-4" /> : num(i)}</span>
            <span className={`${cur ? "font-semibold text-text" : "hidden text-muted md:inline"}`}>{l}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function useCoupon(lang: Lang, subtotal: number) {
  const t = tr(lang);
  const cart = useCart();
  const [result, setResult] = useState<CouponResult | null>(null);
  const [busy, setBusy] = useState(false);

  const reasons: Record<string, string> = {
    invalid: t("الكود ده مش صحيح", "This code isn't valid"),
    expired: t("الكود ده انتهى", "This code has expired"),
    not_started: t("الكود ده لسه مابدأش", "This code isn't active yet"),
    used_up: t("الكود ده اتستخدم للآخر", "This code has been fully used"),
    error: t("مقدرناش نتأكد من الكود دلوقتي. ممكن المحاولة تاني بعد شوية.", "We couldn't check the code right now. Please try again shortly."),
  };
  const message = (r: CouponResult | null) =>
    !r || r.ok ? "" : r.reason === "min_total" ? t(`الكود ده لطلبات فوق ${formatPrice(r.min_total ?? 0, lang)}`, `This code needs an order over ${formatPrice(r.min_total ?? 0, lang)}`) : reasons[r.reason] ?? reasons.invalid;

  async function check(code: string) {
    const c = code.trim().toUpperCase();
    if (!c) return null;
    setBusy(true);
    const { data, error } = await browserClient().rpc("check_coupon", { p_code: c, p_subtotal: subtotal });
    setBusy(false);
    const r: CouponResult = error ? { ok: false, reason: "error" } : (data as CouponResult);
    setResult(r);
    cart.setCoupon(r.ok ? r.code : null);
    return r;
  }

  // re-check a saved code when the cart total changes (minimum order, percent amount)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- re-validate the saved code against the server
    if (cart.ready && cart.coupon && subtotal > 0) void check(cart.coupon);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the total or saved code changes
  }, [cart.ready, cart.coupon, subtotal]);

  return { result, busy, check, message, clear: () => { setResult(null); cart.setCoupon(null); } };
}

export function CouponBox({ lang, coupon }: { lang: Lang; coupon: ReturnType<typeof useCoupon> }) {
  const t = tr(lang);
  const [code, setCode] = useState("");
  const applied = coupon.result?.ok ? coupon.result : null;
  async function submit() {
    const r = await coupon.check(code);
    if (r?.ok) setCode("");
  }
  if (applied)
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl bg-ok-bg px-4 py-3 text-sm text-ok">
        <span className="flex items-center gap-2 font-semibold"><CheckIcon className="size-4" />{t(`كود ${applied.code} اتطبّق`, `Code ${applied.code} applied`)}</span>
        <button type="button" onClick={coupon.clear} aria-label={t("إزالة كود الخصم", "Remove discount code")} className="flex size-9 items-center justify-center rounded-full hover:bg-white/60"><XMarkIcon className="size-4" /></button>
      </div>
    );
  const err = coupon.message(coupon.result);
  return (
    <div role="group" aria-labelledby="coupon-l" className="flex flex-col gap-1.5">
      <label id="coupon-l" htmlFor="coupon" className="text-sm font-semibold">{t("كود الخصم", "Discount code")}</label>
      <div className="flex gap-2">
        <input id="coupon" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submit(); } }} autoComplete="off" dir="ltr" aria-invalid={!!err} aria-describedby={err ? "coupon-err" : undefined} className={`${INPUT} h-12 min-w-0 flex-1 uppercase`} />
        <button type="button" onClick={() => void submit()} disabled={coupon.busy || !code.trim()} className="h-12 flex-none rounded-full border-[1.5px] border-text px-5 text-sm font-semibold disabled:opacity-50">{coupon.busy ? t("بنتأكد…", "Checking…") : t("تطبيق", "Apply")}</button>
      </div>
      {err && <p id="coupon-err" role="alert" className="m-0 text-sm text-sale">{err}</p>}
    </div>
  );
}

function EditPanel({ lang, product, line, onDone }: { lang: Lang; product: Product; line: CartLine; onDone: (v: Variant | null) => void }) {
  const t = tr(lang);
  const current = product.variants?.find((v) => v.id === line.variantId);
  const [color, setColor] = useState(current?.color_hex);
  const [size, setSize] = useState(current?.size_en);
  const colors = colorsOf(product);
  const sizes = [...new Map((product.variants ?? []).map((v) => [v.size_en, v])).values()];
  const chosen = product.variants?.find((v) => v.color_hex === color && v.size_en === size) ?? null;
  return (
    <div className="animate-fade-in mt-3 flex flex-col gap-3 rounded-xl bg-soft p-3.5">
      <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t("اللون", "Colour")}>
        {colors.map((c) => (
          <button key={c.color_hex} type="button" role="radio" aria-checked={c.color_hex === color} aria-label={lang === "ar" ? c.color_ar : c.color_en} onClick={() => setColor(c.color_hex)} className="size-9 rounded-full" style={{ background: c.color_hex, border: c.color_hex === color ? "3px solid #fff" : "1px solid #E7E3DC", boxShadow: c.color_hex === color ? "0 0 0 2px #1C1C1C" : undefined }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("المقاس", "Size")}>
        {sizes.map((s) => {
          const v = product.variants?.find((x) => x.color_hex === color && x.size_en === s.size_en);
          const out = !v || v.stock < 1;
          return (
            <button key={s.size_en} type="button" role="radio" aria-checked={size === s.size_en} disabled={out} onClick={() => setSize(s.size_en)} className={`min-h-10 rounded-full border-[1.5px] px-3.5 text-sm font-medium disabled:border-dashed disabled:text-[#A8A8A8] disabled:line-through ${size === s.size_en ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
              {lang === "ar" ? s.size_ar : s.size_en}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={!chosen || chosen.stock < 1} onClick={() => onDone(chosen)} className="min-h-10 rounded-full bg-ink px-5 text-sm font-semibold text-white disabled:opacity-50">{t("حفظ", "Save")}</button>
        <button type="button" onClick={() => onDone(null)} className="min-h-10 px-3 text-sm font-semibold underline underline-offset-2">{t("إلغاء", "Cancel")}</button>
      </div>
    </div>
  );
}

export function CartView({ lang, products, offers, ratings }: { lang: Lang; products: Product[]; offers: AutoOffers; ratings: Record<string, Rating> }) {
  const t = tr(lang);
  const cart = useCart();
  const wish = useWishlist();
  const toast = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const coupon = useCoupon(lang, cart.subtotal);
  const sum = totals({ subtotal: cart.subtotal, count: cart.count, offers, coupon: coupon.result });
  const free = offers.freeShipOver.on ? offers.freeShipOver.value : null;
  const left = free ? Math.max(0, free - cart.subtotal) : 0;
  const inCart = new Set(cart.lines.map((l) => l.productSlug));
  const cross = products.filter((p) => !inCart.has(p.slug) && (p.variants ?? []).some((v) => v.stock > 0)).slice(0, 4);
  const L = (p: string) => `/${lang}${p}`;
  const nameOf = (l: CartLine) => (lang === "ar" ? l.name_ar : l.name_en);

  function remove(l: CartLine, i: number) {
    cart.remove(l.variantId);
    toast.show({ text: t(`اتشال من السلة: ${nameOf(l)}`, `Removed from cart: ${nameOf(l)}`), action: { label: t("تراجع", "Undo"), run: () => cart.restore(l, i) } });
  }
  function toWishlist(l: CartLine, i: number) {
    cart.remove(l.variantId);
    if (!wish.has(l.productSlug)) wish.toggle(l.productSlug);
    toast.show({ text: t(`اتنقل للمفضلة: ${nameOf(l)}`, `Moved to wishlist: ${nameOf(l)}`), action: { label: t("تراجع", "Undo"), run: () => cart.restore(l, i) } });
  }

  if (!cart.ready) return <div className={`${WRAP} py-24`}><div className="skeleton h-40" /></div>;

  if (!cart.lines.length)
    return (
      <div className={`${WRAP} flex flex-col items-center gap-5 py-20 text-center`}>
        <span className="flex size-20 items-center justify-center rounded-full bg-soft"><ShoppingBagIcon className="size-9" /></span>
        <h1 className="m-0 text-2xl font-bold md:text-3xl">{t("السلة فاضية", "Your cart is empty")}</h1>
        <p className="m-0 max-w-[420px] text-muted">{t("لسه مفيش منتجات في السلة. الأكتر مبيعاً والمفضلة بداية كويسة.", "You haven't added anything yet. Start with our best sellers or check your wishlist.")}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={L("/shop")} className={BTN_P}>{t("التسوّق", "Start shopping")}</Link>
          {wish.slugs.length > 0 && <Link href={L("/wishlist")} className="inline-flex min-h-[52px] items-center rounded-full border-[1.5px] border-text px-6 font-semibold">{t(`المفضلة (${wish.slugs.length})`, `Wishlist (${wish.slugs.length})`)}</Link>}
        </div>
      </div>
    );

  return (
    <>
      <div className={`${WRAP} pt-5 md:pt-6`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="m-0 flex items-baseline gap-2 text-[28px] font-bold md:text-[38px]">{t("السلة", "Cart")}<span className="text-base font-normal text-muted">{t(`${cart.count} قطع`, `${cart.count} items`)}</span></h1>
          <Steps lang={lang} step={1} />
        </div>
        <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div>
            {free && (
              <div className="mb-2 rounded-2xl bg-soft p-4" aria-live="polite">
                <p className="m-0 flex items-center gap-2 text-sm">
                  <TruckIcon className="size-5 flex-none" />
                  {left > 0 ? <span>{t("فاضلك ", "You're ")}<b>{formatPrice(left, lang)}</b>{t(" والتوصيل يبقى مجاني", " away from free delivery")}</span> : <b className="text-ok">{t("التوصيل مجاني لطلبك 🎉", "Your order gets free delivery 🎉")}</b>}
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={free} aria-valuenow={Math.min(free, cart.subtotal)} aria-label={t("التقدّم ناحية التوصيل المجاني", "Progress to free delivery")}>
                  <div className="h-full rounded-full bg-gold transition-all duration-500" style={{ width: `${Math.min(100, (cart.subtotal / free) * 100)}%` }} />
                </div>
              </div>
            )}
            <ul className="m-0 list-none p-0">
              {cart.lines.map((l, i) => {
                const prod = bySlug.get(l.productSlug);
                return (
                  <li key={l.variantId} className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 border-b border-line py-5 md:grid-cols-[120px_minmax(0,1fr)] md:gap-5">
                    <Link href={L(`/p/${l.productSlug}`)} className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-soft">
                      {l.image && <Image src={l.image} alt="" fill sizes="120px" className="object-cover" />}
                    </Link>
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex flex-col gap-1 md:flex-row md:items-start md:justify-between md:gap-4">
                        <Link href={L(`/p/${l.productSlug}`)} className="truncate text-base font-semibold md:text-[17px]">{nameOf(l)}</Link>
                        <span className="text-base font-bold md:order-none">{formatPrice(l.price * l.qty, lang)}</span>
                      </div>
                      <span className="text-sm text-muted">{lang === "ar" ? l.label_ar : l.label_en}{l.qty > 1 ? ` · ${formatPrice(l.price, lang)} ${t("للقطعة", "each")}` : ""}</span>
                      {l.maxQty <= 3 && <span className="text-sm font-semibold text-sale">{t(`فاضل ${l.maxQty} بس من المقاس ده`, `Only ${l.maxQty} left in this size`)}</span>}
                      {prod && editing !== l.variantId && (
                        <button type="button" onClick={() => setEditing(l.variantId)} className="w-fit min-h-9 text-sm font-semibold text-gold-text underline underline-offset-4">{t("تغيير اللون أو المقاس", "Change colour or size")}</button>
                      )}
                      {prod && editing === l.variantId && (
                        <EditPanel lang={lang} product={prod} line={l} onDone={(v) => { if (v && v.id !== l.variantId) { cart.swap(l.variantId, lineFrom(prod, v)); toast.show({ text: t("اتعدّل الاختيار", "Selection updated") }); } setEditing(null); }} />
                      )}
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <div className="flex h-11 items-center rounded-full border-[1.5px] border-line">
                          <button type="button" onClick={() => (l.qty <= 1 ? remove(l, i) : cart.setQty(l.variantId, l.qty - 1))} aria-label={l.qty <= 1 ? t(`إزالة ${nameOf(l)}`, `Remove ${nameOf(l)}`) : t("تقليل الكمية", "Decrease quantity")} className="flex size-11 items-center justify-center">{l.qty <= 1 ? <TrashIcon className="size-4" /> : <MinusIcon className="size-4" />}</button>
                          <span className="w-7 text-center font-semibold" aria-label={t(`الكمية ${l.qty}`, `Quantity ${l.qty}`)}>{l.qty}</span>
                          <button type="button" onClick={() => cart.setQty(l.variantId, l.qty + 1)} disabled={l.qty >= Math.min(l.maxQty, 20)} aria-label={t("زيادة الكمية", "Increase quantity")} className="flex size-11 items-center justify-center disabled:opacity-35"><PlusIcon className="size-4" /></button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => toWishlist(l, i)} aria-label={t(`نقل للمفضلة: ${nameOf(l)}`, `Move to wishlist: ${nameOf(l)}`)} className="flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-sm hover:bg-soft"><HeartIcon className="size-[18px]" /><span className="hidden md:inline">{t("للمفضلة", "Save")}</span></button>
                          <button type="button" onClick={() => remove(l, i)} aria-label={t(`إزالة ${nameOf(l)}`, `Remove ${nameOf(l)}`)} className="flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-sm text-sale hover:bg-soft"><TrashIcon className="size-[18px]" /><span className="hidden md:inline">{t("إزالة", "Remove")}</span></button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Link href={L("/shop")} className="mt-4 inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">{t("→ متابعة التسوّق", "← Continue shopping")}</Link>
          </div>

          <aside aria-labelledby="sum-h" className="flex flex-col gap-4 rounded-2xl border border-line p-5 md:p-6 lg:sticky lg:top-6">
            <h2 id="sum-h" className="m-0 text-xl font-bold">{t("ملخص الطلب", "Order summary")}</h2>
            <CouponBox lang={lang} coupon={coupon} />
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
              <input type="checkbox" checked={cart.giftWrap} onChange={(e) => cart.setGiftWrap(e.target.checked)} className="size-5 accent-ink" />
              <GiftIcon className="size-5" />{t("تغليف هدية ", "Gift wrapping ")}<span className="text-muted">{t("(مجاناً)", "(free)")}</span>
            </label>
            <dl className="m-0 flex flex-col gap-2.5 border-t border-line pt-4 text-[15px]">
              <div className="flex justify-between"><dt>{t(`المجموع (${cart.count} قطع)`, `Subtotal (${cart.count} items)`)}</dt><dd className="m-0">{formatPrice(cart.subtotal, lang)}</dd></div>
              {sum.discount > 0 && <div className="flex justify-between text-ok"><dt>{sum.discountLabel === "bundle" ? t(`خصم ${offers.bundle.percent}٪ على ${offers.bundle.min} قطع`, `${offers.bundle.percent}% off ${offers.bundle.min}+ items`) : t("الخصم", "Discount")}</dt><dd className="m-0">−{formatPrice(sum.discount, lang)}</dd></div>}
              <div className="flex justify-between text-muted"><dt>{t("التوصيل", "Delivery")}</dt><dd className="m-0">{free && left === 0 ? <span className="font-semibold text-ok">{t("مجاني", "Free")}</span> : t("بيتحسب في الخطوة الجاية", "Calculated at the next step")}</dd></div>
              <div className="flex justify-between border-t border-line pt-3 text-lg font-bold"><dt>{t("الإجمالي", "Total")}</dt><dd className="m-0">{formatPrice(sum.total, lang)}</dd></div>
            </dl>
            <Link href={L("/checkout")} className={`${BTN_P} w-full`}>{t("متابعة الطلب", "Checkout")}<LockClosedIcon className="size-[18px]" /></Link>
            <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm text-muted">
              <li className="flex items-center gap-2"><BanknotesIcon className="size-[18px] flex-none" />{t("الدفع عند الاستلام — بعد فحص الطلب", "Cash on delivery — check your order first")}</li>
              <li className="flex items-center gap-2"><ArrowUturnLeftIcon className="size-[18px] flex-none" />{t("إرجاع أو استبدال خلال ١٤ يوم", "Return or exchange within 14 days")}</li>
              <li className="flex items-center gap-2"><TruckIcon className="size-[18px] flex-none" />{t("24–48 ساعة في القاهرة والجيزة", "24–48 hours in Cairo and Giza")}</li>
            </ul>
          </aside>
        </div>
      </div>

      {cross.length > 0 && (
        <section aria-labelledby="x-h" className={`${WRAP} flex flex-col gap-6 pt-14 md:pt-20`}>
          <h2 id="x-h" className={H2}>{t("بيشتروا معاه كتير", "Often bought together")}</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-6">
            {cross.map((p) => <ProductCard key={p.id} product={p} lang={lang} rating={ratings[p.id]} />)}
          </div>
        </section>
      )}
    </>
  );
}

