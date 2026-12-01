"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BellIcon, CheckIcon, ClipboardDocumentListIcon, CubeIcon, StarIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { SourceMark, type OrderSource } from "./OrderSource";

type Item = { id: string; kind: "order" | "review" | "stock"; at: string; title: string; sub: string; href: string; source?: OrderSource };
const SEEN_KEY = "alnajaar-admin-notif-seen";

function ago(iso: string, lang: Lang) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar-EG" : "en", { numeric: "auto" });
  if (s < 60) return rtf.format(0, "second");
  if (s < 3600) return rtf.format(-Math.round(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
  return rtf.format(-Math.round(s / 86400), "day");
}

/** Header bell: a panel with new orders, reviews waiting and low stock. */
export function NotificationBell({ tr, lang, show, onChange }: { tr: (a: string, e: string) => string; lang: Lang; show: { orders: boolean; content: boolean; logs: boolean }; onChange?: () => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [seen, setSeen] = useState<number>(0);
  const [tab, setTab] = useState<"all" | "order" | "review" | "stock">("all");
  const wrap = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    const sb = browserClient();
    const [o, r, v] = await Promise.all([
      show.orders ? sb.from("orders").select("id,order_number,customer_name,total,created_at,source").eq("status", "new").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: [] }),
      show.content ? sb.from("reviews").select("id,name,rating,created_at").eq("status", "pending").order("created_at", { ascending: false }).limit(5) : Promise.resolve({ data: [] }),
      show.content ? sb.from("variants").select("id,stock,size_ar,size_en,color_ar,color_en,products(id,name_ar,name_en)").lte("stock", 3).order("stock").limit(6) : Promise.resolve({ data: [] }),
    ]);
    type O = { id: string; order_number: number; customer_name: string; total: number; created_at: string; source?: OrderSource };
    type R = { id: string; name: string; rating: number; created_at: string };
    type V = { id: string; stock: number; size_ar: string; size_en: string; color_ar: string; color_en: string; products: { id: string; name_ar: string; name_en: string } | null };
    const list: Item[] = [
      ...((o.data ?? []) as O[]).map((x) => ({ id: `o${x.id}`, kind: "order" as const, at: x.created_at, title: tr(`طلب جديد #${x.order_number}`, `New order #${x.order_number}`), sub: `${x.customer_name} · ${formatPrice(Number(x.total), lang)}`, href: `/admin/orders?id=${x.id}`, source: x.source ?? "website" })),
      ...((r.data ?? []) as R[]).map((x) => ({ id: `r${x.id}`, kind: "review" as const, at: x.created_at, title: tr(`تقييم ${x.rating}★ مستني مراجعة`, `${x.rating}★ review to check`), sub: x.name, href: "/admin/reviews" })),
      ...((v.data ?? []) as unknown as V[]).map((x) => ({ id: `v${x.id}`, kind: "stock" as const, at: "", title: x.stock === 0 ? tr("خلص من المخزون", "Sold out") : tr(`فاضل ${x.stock} بس`, `Only ${x.stock} left`), sub: `${lang === "ar" ? x.products?.name_ar : x.products?.name_en} · ${lang === "ar" ? `${x.size_ar} · ${x.color_ar}` : `${x.size_en} · ${x.color_en}`}`, href: "/admin/products" })),
    ];
    setItems(list);
  }, [show.orders, show.content, tr, lang]);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore last-read time
      setSeen(Number(localStorage.getItem(SEEN_KEY)) || 0);
    } catch { /* */ }
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btnRef.current?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const isNew = (i: Item) => !!i.at && new Date(i.at).getTime() > seen;
  const unread = (items ?? []).filter(isNew).length;
  const markSeen = () => { const now = Date.now(); setSeen(now); try { localStorage.setItem(SEEN_KEY, String(now)); } catch { /* */ } };
  const toggle = () => { if (!open) void load().then(() => onChange?.()); setOpen(!open); };
  const shown = (items ?? []).filter((i) => tab === "all" || i.kind === tab);
  const n = (k: Item["kind"]) => (items ?? []).filter((i) => i.kind === k).length;
  const icon = { order: ClipboardDocumentListIcon, review: StarIcon, stock: CubeIcon };
  const tone = { order: "bg-[#E4ECFA] text-[#20408F]", review: "bg-gold-pale text-gold-text", stock: "bg-[#F8E3DD] text-[#8E3420]" };
  const tabs = ([["all", tr("الكل", "All"), (items ?? []).length], show.orders && ["order", tr("الطلبات", "Orders"), n("order")], show.content && ["review", tr("التقييمات", "Reviews"), n("review")], show.content && ["stock", tr("المخزون", "Stock"), n("stock")]].filter(Boolean)) as [typeof tab, string, number][];

  return (
    <div ref={wrap} className="relative">
      <button ref={btnRef} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={tr(`التنبيهات${unread ? `: ${unread} جديد` : ""}`, `Notifications${unread ? `: ${unread} new` : ""}`)} className={`relative flex size-10 items-center justify-center rounded-full border transition-colors ${open ? "border-ink bg-ink text-white" : "border-line hover:bg-soft"}`}>
        <BellIcon className={`size-5 ${unread && !open ? "animate-[bell_1.2s_ease-in-out_2]" : ""}`} />
        {unread > 0 && <span aria-hidden="true" dir="ltr" className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-sale px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label={tr("التنبيهات", "Notifications")} className="animate-fade-in fixed inset-x-3 top-[64px] z-[80] flex max-h-[min(560px,calc(100dvh-90px))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-16px_rgba(22,33,42,0.35)] sm:absolute sm:inset-x-auto sm:end-0 sm:top-[calc(100%+10px)] sm:w-[400px]">
          <div className="flex flex-none items-center justify-between gap-2 border-b border-line px-4 py-3">
            <b className="text-base">{tr("التنبيهات", "Notifications")}</b>
            <span className="flex items-center gap-1">
              {unread > 0 && <button type="button" onClick={markSeen} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-gold-text hover:bg-soft"><CheckIcon className="size-4" />{tr("تعليم الكل كمقروء", "Mark all as read")}</button>}
              <button type="button" onClick={() => setOpen(false)} aria-label={tr("إغلاق", "Close")} className="flex size-9 items-center justify-center rounded-full hover:bg-soft sm:hidden"><XMarkIcon className="size-5" /></button>
            </span>
          </div>
          <div role="tablist" className="no-scrollbar flex flex-none gap-1 overflow-x-auto border-b border-line px-3 py-2">
            {tabs.map(([k, l, c]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${tab === k ? "bg-ink text-white" : "text-text hover:bg-soft"}`}>{l}<span className={tab === k ? "text-white/70" : "text-muted"}>{c}</span></button>
            ))}
          </div>
          <ul className="m-0 flex-1 list-none overflow-y-auto p-1.5">
            {!items ? <li className="p-6 text-center text-sm text-muted">{tr("بنحمّل…", "Loading…")}</li> : shown.length === 0 ? (
              <li className="flex flex-col items-center gap-2 p-8 text-center"><span className="flex size-12 items-center justify-center rounded-full bg-ok-bg text-ok"><CheckIcon className="size-6" /></span><b>{tr("كله تمام", "All caught up")}</b><span className="text-sm text-muted">{tr("مفيش حاجة مستنياك دلوقتي.", "Nothing is waiting for you right now.")}</span></li>
            ) : shown.map((i) => {
              const Icon = icon[i.kind];
              return (
                <li key={i.id}>
                  <Link href={i.href} onClick={() => setOpen(false)} className={`flex items-start gap-3 rounded-xl p-2.5 hover:bg-soft ${isNew(i) ? "bg-[#F4F8FF]" : ""}`}>
                    {i.source ? <SourceMark s={i.source} size="size-10" /> : <span className={`flex size-10 flex-none items-center justify-center rounded-full ${tone[i.kind]}`}><Icon className="size-5" /></span>}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-2"><b className="truncate text-[15px]">{i.title}</b>{isNew(i) && <span className="size-2 flex-none rounded-full bg-[#2F6FEB]" aria-label={tr("جديد", "New")} />}</span>
                      <span className="truncate text-sm text-muted">{i.sub}</span>
                    </span>
                    {i.at && <span className="flex-none text-xs text-muted">{ago(i.at, lang)}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="grid auto-cols-fr grid-flow-col gap-px border-t border-line bg-line text-center text-sm font-semibold">
            {show.orders && <Link href="/admin/orders?status=new" onClick={() => setOpen(false)} className="bg-white py-3 hover:bg-soft">{tr("كل الطلبات الجديدة", "All new orders")}</Link>}
            {show.logs && <Link href="/admin/logs" onClick={() => setOpen(false)} className="bg-white py-3 hover:bg-soft">{tr("سجل النشاط", "Activity log")}</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
