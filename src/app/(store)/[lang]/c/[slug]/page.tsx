import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getCategories, getProducts, withChildren } from "@/lib/data";
import { pick } from "@/lib/types";
import { ListingPage } from "@/components/store/ListingPage";

export async function generateMetadata({ params }: PageProps<"/[lang]/c/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const cat = (await getCategories()).find((c) => c.slug === slug);
  return { title: cat && isLang(lang) ? pick(cat, "name", lang) : undefined };
}

export default async function CategoryPage({ params }: PageProps<"/[lang]/c/[slug]">) {
  const { lang, slug } = await params;
  if (!isLang(lang)) notFound();
  const cats = await getCategories();
  const cat = cats.find((c) => c.slug === slug);
  if (!cat) notFound();
  const products = await getProducts(withChildren(cats, cat.id));
  return <ListingPage lang={lang} title={pick(cat, "name", lang)} sub="" products={products} cats={cats} parent={cat} />;
}
