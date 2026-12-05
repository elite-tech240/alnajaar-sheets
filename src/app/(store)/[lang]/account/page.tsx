import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { AccountView } from "@/components/store/AccountView";

export async function generateMetadata({ params }: PageProps<"/[lang]/account">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "ar" ? "تتبّع الطلب" : "Track your order", robots: { index: false } };
}

export default async function Account({ params }: PageProps<"/[lang]/account">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <Suspense><AccountView lang={lang} /></Suspense>;
}
