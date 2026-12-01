import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getProducts, getRatings } from "@/lib/data";
import { WishlistView } from "@/components/store/WishlistView";

export async function generateMetadata({ params }: PageProps<"/[lang]/wishlist">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "ar" ? "المفضلة" : "Wishlist", robots: { index: false } };
}

export default async function Wishlist({ params }: PageProps<"/[lang]/wishlist">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const [products, ratings] = await Promise.all([getProducts(), getRatings()]);
  return <WishlistView lang={lang} products={products} ratings={ratings} />;
}
