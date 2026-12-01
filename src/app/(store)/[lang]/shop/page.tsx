import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getCategories, getProducts } from "@/lib/data";
import { ListingPage } from "@/components/store/ListingPage";

export async function generateMetadata({ params }: PageProps<"/[lang]/shop">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "ar" ? "كل المنتجات" : "All products" };
}

export default async function Shop({ params }: PageProps<"/[lang]/shop">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const [products, cats] = await Promise.all([getProducts(), getCategories()]);
  return (
    <ListingPage
      lang={lang}
      title={lang === "ar" ? "كل المنتجات" : "All products"}
      sub={lang === "ar" ? "مفارش وملايات وفوط بكل المقاسات." : "Bedding, sheets and towels in every size."}
      products={products}
      cats={cats}
      parent={null}
    />
  );
}
