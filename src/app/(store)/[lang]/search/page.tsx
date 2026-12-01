import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getCategories, getProducts, getRatings, withChildren } from "@/lib/data";
import { imageUrl } from "@/lib/supabase";
import { pick } from "@/lib/types";
import { SearchView } from "@/components/store/SearchView";

export async function generateMetadata({ params }: PageProps<"/[lang]/search">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "ar" ? "بحث" : "Search", robots: { index: false } };
}

export default async function Search({ params }: PageProps<"/[lang]/search">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const [products, cats, ratings] = await Promise.all([getProducts(), getCategories(), getRatings()]);
  const top = cats.filter((c) => !c.parent_id).map((c) => ({ id: c.id, slug: c.slug, name: pick(c, "name", lang), img: imageUrl(c.image_url), ids: withChildren(cats, c.id) }));
  return (
    <Suspense>
      <SearchView lang={lang} products={products} cats={top} ratings={ratings} />
    </Suspense>
  );
}
