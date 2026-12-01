import { Suspense } from "react";
import type { Category, Lang, Product } from "@/lib/types";
import { pick } from "@/lib/types";
import { getRatings, getSetting, withChildren } from "@/lib/data";
import { Listing } from "./Listing";
import { qtyRule } from "@/lib/pricing";

export async function ListingPage({ lang, title, sub, products, cats, parent }: { lang: Lang; title: string; sub: string; products: Product[]; cats: Category[]; parent: Category | null }) {
  const [ratings, offers] = await Promise.all([getRatings(), getSetting("offers")]);
  // "Type" filter: sub-categories of this category, or top-level categories on the all-products page
  const pool = parent ? cats.filter((c) => c.parent_id === parent.id) : cats.filter((c) => !c.parent_id);
  const types = pool.map((c) => ({ key: c.slug, label: pick(c, "name", lang), ids: withChildren(cats, c.id) })).filter((x) => products.some((p) => x.ids.includes(p.category_id ?? "")));
  const crumbs = [{ href: `/${lang}`, label: lang === "ar" ? "الرئيسية" : "Home" }];
  if (parent?.parent_id) {
    const up = cats.find((c) => c.id === parent.parent_id);
    if (up) crumbs.push({ href: `/${lang}/c/${up.slug}`, label: pick(up, "name", lang) });
  } else if (parent) crumbs.push({ href: `/${lang}/shop`, label: lang === "ar" ? "كل المنتجات" : "All products" });
  return (
    <Suspense>
      <Listing lang={lang} products={products} types={types} ratings={ratings} title={title} sub={sub} crumbs={crumbs} bundle={(() => { const r = qtyRule(offers); return r ? { percent: r.percent, min: r.min } : null; })()} />
    </Suspense>
  );
}
