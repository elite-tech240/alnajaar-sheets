import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getProducts, getRatings, getSetting } from "@/lib/data";
import { CartView } from "@/components/store/CartView";

export const metadata: Metadata = { title: "Cart", robots: { index: false } };

export default async function CartPage({ params }: PageProps<"/[lang]/cart">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const [products, offers, ratings] = await Promise.all([getProducts(), getSetting("offers"), getRatings()]);
  return <CartView lang={lang} products={products} offers={offers} ratings={ratings} />;
}
