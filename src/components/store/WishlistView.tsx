"use client";

import Link from "next/link";
import { HeartIcon, ShoppingBagIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { Lang, Product } from "@/lib/types";
import { pick } from "@/lib/types";
import { useCart } from "../cart";
import { useToast, useWishlist } from "./providers";
import { ProductCard, lineFrom, type Rating } from "./ProductCard";
import { BTN_P, BTN_S, tr, WRAP } from "./kit";

export function WishlistView({ lang, products, ratings }: { lang: Lang; products: Product[]; ratings: Record<string, Rating> }) {
  const t = tr(lang);
  const wish = useWishlist();
  const cart = useCart();
  const toast = useToast();
  const items = wish.slugs.map((s) => products.find((p) => p.slug === s)).filter(Boolean) as Product[];
  // a single in-stock option can go straight to the cart; anything else needs a choice on the product page
  const quick = items.map((p) => ({ p, v: (p.variants ?? []).filter((v) => v.stock > 0) })).filter((x) => x.v.length > 0);

  function addAll() {
    let n = 0;
    for (const { p, v } of quick) { cart.add(lineFrom(p, v[0])); n++; }
    toast.show({ text: t(`اتضاف ${n} منتجات للسلة بأول مقاس متاح، وتغيير المقاس متاح من السلة`, `Added ${n} items to your cart in the first available size — you can change it in the cart`), href: `/${lang}/cart`, hrefLabel: t("عرض السلة", "View cart") });
  }
  function remove(p: Product) {
    const at = wish.slugs.indexOf(p.slug);
    wish.remove(p.slug);
    toast.show({ text: t(`اتشال من المفضلة: ${pick(p, "name", lang)}`, `Removed: ${pick(p, "name", lang)}`), action: { label: t("تراجع", "Undo"), run: () => wish.restore(p.slug, at) } });
  }

  if (!wish.ready) return <div className={`${WRAP} py-24`}><div className="skeleton h-40" /></div>;

  return (
    <div className={`${WRAP} pt-5 md:pt-6`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 flex items-baseline gap-2 text-[28px] font-bold md:text-[38px]">{t("المفضلة", "Wishlist")}<span className="text-base font-normal text-muted">{t(`${items.length} منتج`, `${items.length} items`)}</span></h1>
          <p className="m-0 mt-1 text-sm text-muted">{t("محفوظة على الجهاز ده.", "Saved on this device.")}</p>
        </div>
        {quick.length > 0 && <button type="button" onClick={addAll} className={BTN_S}><ShoppingBagIcon className="size-5" />{t("إضافة المتاح للسلة", "Add available to cart")}</button>}
      </div>
      {items.length ? (
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-6">
          {items.map((p) => (
            <div key={p.id} className="relative flex flex-col gap-2">
              <ProductCard product={p} lang={lang} rating={ratings[p.id]} />
              <button type="button" onClick={() => remove(p)} className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-semibold text-muted underline underline-offset-2"><XMarkIcon className="size-4" />{t("إزالة", "Remove")}</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl bg-soft px-6 py-16 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-white"><HeartIcon className="size-8" /></span>
          <h2 className="m-0 text-xl font-bold">{t("المفضلة فاضية", "Your wishlist is empty")}</h2>
          <p className="m-0 max-w-[420px] text-muted">{t("القلب اللي على أي منتج بيحفظه هنا للرجوع له بعدين.", "Tap the heart on any product to save it here for later.")}</p>
          <Link href={`/${lang}/shop`} className={BTN_P}>{t("تصفّح المنتجات", "Browse products")}</Link>
        </div>
      )}
    </div>
  );
}
