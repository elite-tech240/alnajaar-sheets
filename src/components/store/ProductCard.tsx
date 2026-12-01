"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BellIcon, HeartIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { HeartIcon as HeartSolid } from "@heroicons/react/24/solid";
import type { Lang, Product, Variant } from "@/lib/types";
import { pick } from "@/lib/types";
import { formatPrice } from "@/lib/i18n";
import { imageUrl } from "@/lib/supabase";
import { useCart } from "../cart";
import { useToast, useWishlist } from "./providers";
import { tr } from "./kit";

export type Rating = { avg: number; n: number } | undefined;

export function colorsOf(p: Product) {
  const map = new Map<string, Variant>();
  for (const v of p.variants ?? []) if (!map.has(v.color_hex)) map.set(v.color_hex, v);
  return [...map.values()];
}

export function priceOf(p: Product, v?: Variant | null) {
  if (v) return Number(v.price ?? p.price);
  const prices = (p.variants ?? []).map((x) => Number(x.price ?? p.price));
  return prices.length ? Math.min(...prices) : Number(p.price);
}

export function lineFrom(p: Product, v: Variant, qty = 1) {
  const idx = colorsOf(p).findIndex((c) => c.color_hex === v.color_hex);
  return {
    variantId: v.id,
    productSlug: p.slug,
    name_ar: p.name_ar,
    name_en: p.name_en,
    label_ar: `${v.size_ar} · ${v.color_ar}`,
    label_en: `${v.size_en} · ${v.color_en}`,
    price: priceOf(p, v),
    image: imageUrl(p.images?.[Math.max(0, idx)] ?? p.images?.[0]),
    qty,
    maxQty: v.stock,
  };
}

export function RatingLine({ lang, rating }: { lang: Lang; rating: Rating }) {
  const t = tr(lang);
  return (
    <span className="truncate text-sm text-muted">
      {rating && rating.n > 0 ? (
        <>
          <span className="text-text" aria-hidden="true">★</span> {rating.avg.toFixed(1)} · {t(`${rating.n} تقييم`, `${rating.n} reviews`)}
        </>
      ) : (
        t("لسه مفيش تقييمات", "No reviews yet")
      )}
    </span>
  );
}

export function ProductCard({ product: p, lang, sizes = "(min-width: 1024px) 300px, 50vw" }: { product: Product; lang: Lang; rating?: Rating; sizes?: string }) {
  const t = tr(lang);
  const cart = useCart();
  const wish = useWishlist();
  const toast = useToast();
  const name = pick(p, "name", lang);
  const badge = lang === "ar" ? p.badge_ar : p.badge_en;
  const colors = useMemo(() => colorsOf(p), [p]);
  const [ci, setCi] = useState(0);
  const [picking, setPicking] = useState(false);
  const col = colors[ci];
  const img = imageUrl(p.images?.[Math.min(ci, (p.images?.length ?? 1) - 1)] ?? p.images?.[0]);
  const inColor = (p.variants ?? []).filter((v) => v.color_hex === col?.color_hex);
  const soldOut = !(p.variants ?? []).some((v) => v.stock > 0);
  const price = priceOf(p);
  const onSale = !!p.compare_price && p.compare_price > price;
  const href = `/${lang}/p/${p.slug}`;
  const fav = wish.has(p.slug);

  function add(v: Variant) {
    cart.add(lineFrom(p, v));
    setPicking(false);
    toast.show({ text: t(`اتضاف للسلة: ${name} · ${v.size_ar}`, `Added to cart: ${name} · ${v.size_en}`), href: `/${lang}/cart`, hrefLabel: t("عرض السلة", "View cart") });
  }

  function quick() {
    if (soldOut) return toast.show({ text: t(`هنبعتلك رسالة أول ما «${name}» يرجع`, `We'll message you when “${name}” is back`) });
    if (inColor.length === 1 && inColor[0].stock > 0) return add(inColor[0]);
    setPicking(!picking);
  }

  function toggleFav() {
    const added = wish.toggle(p.slug);
    toast.show({ text: added ? t(`اتحفظ في المفضلة: ${name}`, `Saved to wishlist: ${name}`) : t(`اتشال من المفضلة: ${name}`, `Removed from wishlist: ${name}`), href: added ? `/${lang}/wishlist` : undefined, hrefLabel: t("عرض المفضلة", "View wishlist") });
  }

  return (
    <article className="h-full min-w-0">
      <div className="group relative aspect-[3/4] overflow-hidden rounded-[20px] bg-soft md:rounded-[28px]">
        <Link href={href} title={name} className="absolute inset-0" aria-label={name}>
          {img && <Image src={img} alt="" fill sizes={sizes} className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />}
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-[linear-gradient(to_top,rgba(16,24,30,0.82),rgba(16,24,30,0.45)_45%,transparent)]" />
        </Link>
        {(soldOut || badge || onSale) && (
          <span className={`pointer-events-none absolute start-2.5 top-2.5 rounded-full px-3 py-1.5 text-[13px] font-semibold md:start-3.5 md:top-3.5 ${soldOut ? "bg-white text-sale" : "bg-white text-text"}`}>
            {soldOut ? t("خلصان", "Sold out") : badge || t("عرض", "Sale")}
          </span>
        )}
        <button type="button" onClick={toggleFav} aria-pressed={fav} aria-label={(fav ? t("إزالة من المفضلة: ", "Remove from wishlist: ") : t("إضافة للمفضلة: ", "Add to wishlist: ")) + name} className="absolute end-2.5 top-2.5 flex size-11 items-center justify-center rounded-full bg-white text-text">
          {fav ? <HeartSolid className="animate-pop size-5 text-sale" /> : <HeartIcon className="size-5" />}
        </button>
        {!picking && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3.5 text-white md:p-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="line-clamp-2 text-[15px] font-semibold leading-snug md:text-base">{name}</span>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className={`text-base font-bold md:text-[17px] ${onSale ? "text-[#FFD2C2]" : ""}`}>{formatPrice(price, lang)}</span>
                {onSale && <span className="text-[13px] text-white/70 line-through">{formatPrice(p.compare_price!, lang)}</span>}
              </span>
              <span className="pointer-events-auto mt-0.5"><div className="flex flex-none gap-1.5" role="radiogroup" aria-label={t(`${colors.length} ألوان متاحة`, `${colors.length} colours available`)}>
          {colors.slice(0, 5).map((c, i) => (
            <button
              key={c.color_hex}
              type="button"
              role="radio"
              aria-checked={i === ci}
              aria-label={lang === "ar" ? c.color_ar : c.color_en}
              onClick={() => setCi(i)}
              className="relative size-3.5 rounded-full border border-white/70 before:absolute before:-inset-[14px] before:content-['']"
              style={{ background: c.color_hex, boxShadow: i === ci ? "0 0 0 2px rgba(0,0,0,0.35), 0 0 0 3.5px #fff" : undefined }}
            />
          ))}
        </div></span>
            </div>
            <button
              type="button"
              onClick={quick}
              aria-expanded={soldOut ? undefined : picking}
              aria-label={soldOut ? t(`نبّهني لما يرجع: ${name}`, `Notify me: ${name}`) : t(`إضافة للسلة: ${name}`, `Add to cart: ${name}`)}
              title={soldOut ? t("نبّهني لما يرجع", "Notify me") : t("إضافة للسلة", "Add to cart")}
              className="pointer-events-auto flex size-11 flex-none items-center justify-center rounded-full bg-white text-text shadow-[0_4px_12px_rgba(0,0,0,0.18)] transition-transform hover:scale-105 active:scale-95"
            >
              {soldOut ? <BellIcon className="size-5" /> : <PlusIcon className="size-5" />}
            </button>
          </div>
        )}
        {picking && (
          <div role="group" aria-label={t("اختيار المقاس", "Choose a size")} className="animate-slide-up absolute inset-x-2.5 bottom-2.5 z-10 flex flex-col gap-2.5 rounded-[20px] bg-white p-3.5 text-text shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{t("اختيار المقاس", "Choose a size")}{colors.length > 1 && col ? ` · ${lang === "ar" ? col.color_ar : col.color_en}` : ""}</span><button type="button" onClick={() => setPicking(false)} aria-label={t("إغلاق", "Close")} className="-me-1.5 flex size-9 items-center justify-center rounded-full hover:bg-soft"><XMarkIcon className="size-5" /></button></span>
            <div className="grid grid-cols-2 gap-2">
              {inColor.map((v) => (
                <button key={v.id} type="button" disabled={v.stock < 1} onClick={() => add(v)} className="min-h-11 rounded-full border border-line bg-white text-sm hover:border-text disabled:cursor-not-allowed disabled:text-[#A8A8A8] disabled:line-through">
                  {lang === "ar" ? v.size_ar : v.size_en}
                </button>
              ))}
            </div>
          </div>
        )}

      </div>
    </article>
  );
}
