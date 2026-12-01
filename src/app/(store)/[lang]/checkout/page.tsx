import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getSetting, getZones } from "@/lib/data";
import { CheckoutView } from "@/components/store/CheckoutView";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function Checkout({ params }: PageProps<"/[lang]/checkout">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const [zones, offers, store] = await Promise.all([getZones(), getSetting("offers"), getSetting("store")]);
  return <CheckoutView lang={lang} zones={zones} offers={offers} store={store} />;
}
