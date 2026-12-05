"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftIcon, ArrowRightIcon, BanknotesIcon, ChartBarIcon, ClipboardDocumentListIcon, ExclamationTriangleIcon, PaintBrushIcon, PhoneIcon, PlusIcon, StarIcon, TicketIcon, TruckIcon, UserGroupIcon,
} from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import { useAdmin } from "@/components/admin/AdminShell";
import { ORDER_SOURCES, SOURCE_NAME, SOURCE_TONE, SourceMark } from "@/components/admin/OrderSource";
import { btn, Card, Chips, PageHead, Skeleton } from "@/components/admin/ui";
import { change, FOREVER, kpis, series, topProducts, windows, type OrderWithItems, type Period } from "@/components/admin/stats";
import { net, counts } from "@/lib/pricing";

type LowRow = { id: string; size_ar: string; size_en: string; color_ar: string; color_en: string; stock: number; products: { name_ar: string; name_en: string } | null };

export default function Dashboard() {
  const { tr, lang } = useAdmin();
  const [orders, setOrders] = useState<OrderWithItems[] | null>(null);
  const [low, setLow] = useState<LowRow[]>([]);
  const [pending, setPending] = useState(0);
  const [p, setP] = useState<Period>("7");
  const [loadedAt, setLoadedAt] = useState(0);

  useEffect(() => {
    const sb = browserClient();
    const since = new Date(); since.setDate(since.getDate() - 62);
    void Promise.all([
      sb.from("orders").select("*, order_items(name_ar,name_en,qty,line_total)").gte("created_at", since.toISOString()).order("created_at", { ascending: false }),
      sb.from("variants").select("id,size_ar,size_en,color_ar,color_en,stock,products(name_ar,name_en)").lte("stock", 3).order("stock").limit(20),
      sb.from("reviews").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]).then(([o, v, r]) => {
      setOrders((o.data ?? []) as OrderWithItems[]);
      setLow((v.data ?? []) as unknown as LowRow[]);
      setPending(r.error ? 0 : r.count ?? 0);
      setLoadedAt(Date.now());
    });
  }, []);

  const data = useMemo(() => {
    if (!orders) return null;
    const { start, prevStart } = windows(p === "365" ? "30" : p);
    const now = kpis(orders, start, FOREVER);
    const prev = kpis(orders, prevStart, start);
    const late = orders.filter((o) => o.status === "new" && loadedAt - new Date(o.created_at).getTime() > 86400_000).length;
    const unshipped = orders.filter((o) => o.status === "new" || o.status === "packed").length;
    const live = now.list.filter((o) => counts(o));
    const bySource = ORDER_SOURCES.map((k) => {
      const os = live.filter((o) => (o.source ?? "website") === k);
      return { k, count: os.length, sales: os.reduce((a, o) => a + net(o), 0) };
    }).sort((a, b) => b.count - a.count);
    return { now, prev, late, unshipped, chart: series(now.list, p, lang), top: topProducts(now.list, 4), bySource, liveCount: live.length };
  }, [orders, p, lang, loadedAt]);

  const Arrow = lang === "ar" ? ArrowLeftIcon : ArrowRightIcon;
  const pct = (a: number, b: number) => {
    const c = change(a, b);
    return <span className={`text-xs font-semibold ${c === 0 ? "text-muted" : c > 0 ? "text-ok" : "text-sale"}`}>{c > 0 ? "▲" : c < 0 ? "▼" : ""} {Math.round(Math.abs(c) * 100)}% <span className="font-normal text-muted">{tr("عن الفترة اللي فاتت", "vs previous period")}</span></span>;
  };
  const hour = new Date().getHours();
  const greet = hour < 12 ? tr("صباح الخير", "Good morning") : tr("مساء الخير", "Good evening");

  const alerts = data ? [
    data.unshipped > 0 && { href: "/admin/orders?status=new", Icon: TruckIcon, tone: "bg-[#FBEFD5] text-[#7A5300]", title: tr(`${data.unshipped} طلب مستني شحن`, `${data.unshipped} orders to ship`), sub: data.late ? tr(`${data.late} متأخرين يوم أو أكتر`, `${data.late} waiting a day or more`) : tr("كلهم في الميعاد", "All on time") },
    low.length > 0 && { href: "/admin/products", Icon: ExclamationTriangleIcon, tone: "bg-[#F8E3DD] text-[#8E3420]", title: tr(`${low.length} نوع مخزونه قليل`, `${low.length} variants running low`), sub: low[0] ? `${lang === "ar" ? low[0].products?.name_ar : low[0].products?.name_en} · ${lang === "ar" ? low[0].size_ar : low[0].size_en}: ${low[0].stock}` : "" },
    pending > 0 && { href: "/admin/reviews", Icon: StarIcon, tone: "bg-[#E4ECFA] text-[#20408F]", title: tr(`${pending} تقييمات مستنية مراجعة`, `${pending} reviews to check`), sub: tr("بتظهر في المتجر بعد النشر", "They go live once published") },
  ].filter(Boolean) as { href: string; Icon: typeof TruckIcon; tone: string; title: string; sub: string }[] : [];

  const shortcuts = [
    { href: "/admin/products", Icon: PlusIcon, label: tr("إضافة منتج", "Add product") },
    { href: "/admin/orders?new=1", Icon: PhoneIcon, label: tr("تسجيل طلب يدوي", "Log a manual order") },
    { href: "/admin/offers", Icon: TicketIcon, label: tr("كوبون جديد", "New coupon") },
    { href: "/admin/storefront", Icon: PaintBrushIcon, label: tr("تعديل البانر", "Edit the banner") },
  ];
  const max = Math.max(1, ...(data?.chart.map((b) => b.value) ?? [1]));

  return (
    <>
      <PageHead title={tr("الرئيسية", "Dashboard")} sub={`${greet} — ${alerts.length ? tr("دي الحاجات اللي محتاجة تتعمل النهارده.", "here's what needs doing today.") : tr("مفيش حاجة مستعجلة النهارده.", "nothing urgent today.")}`} actions={<Link href="/admin/products" className={btn.primary}><PlusIcon className="size-[18px]" />{tr("منتج جديد", "New product")}</Link>} />
      {!data ? <Skeleton rows={6} /> : (
        <div className="flex flex-col gap-6">
          {alerts.length > 0 && (
            <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-3">
              {alerts.map((a) => (
                <li key={a.href}>
                  <Link href={a.href} className="flex h-full items-center gap-3 rounded-2xl border border-line bg-white p-4 hover:border-line-2">
                    <span className={`flex size-11 flex-none items-center justify-center rounded-full ${a.tone}`}><a.Icon className="size-5" /></span>
                    <span className="flex min-w-0 flex-1 flex-col"><b className="text-[15px]">{a.title}</b><span className="truncate text-sm text-muted">{a.sub}</span></span>
                    <Arrow className="size-4 flex-none text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <section aria-labelledby="sc-h">
            <h2 id="sc-h" className="m-0 mb-3 text-base font-bold">{tr("اختصارات", "Shortcuts")}</h2>
            <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
              {shortcuts.map((s) => (
                <li key={s.label}><Link href={s.href} className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-[15px] font-semibold hover:border-line-2"><span className="flex size-9 flex-none items-center justify-center rounded-full bg-ink text-white"><s.Icon className="size-[18px]" /></span>{s.label}</Link></li>
              ))}
            </ul>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 text-base font-bold">{tr("الأداء", "Performance")}</h2>
            <Chips label={tr("الفترة", "Period")} value={p} onChange={setP} items={[{ key: "today", label: tr("النهارده", "Today") }, { key: "7", label: tr("7 أيام", "7 days") }, { key: "30", label: tr("30 يوم", "30 days") }]} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
            {[
              { Icon: BanknotesIcon, label: tr("المبيعات", "Sales"), value: formatPrice(data.now.sales, lang), d: pct(data.now.sales, data.prev.sales) },
              { Icon: ClipboardDocumentListIcon, label: tr("عدد الطلبات", "Orders"), value: String(data.now.count), d: pct(data.now.count, data.prev.count) },
              { Icon: ChartBarIcon, label: tr("متوسط قيمة الطلب", "Average order"), value: formatPrice(Math.round(data.now.aov), lang), d: pct(data.now.aov, data.prev.aov) },
              { Icon: UserGroupIcon, label: tr("عملاء جداد", "New customers"), value: String(data.now.newCustomers), d: pct(data.now.newCustomers, data.prev.newCustomers) },
            ].map(({ Icon, label, value, d }) => (
              <Card key={label} className="flex flex-col gap-2 !p-4 md:!p-5">
                <span className="flex items-center justify-between text-sm text-muted">{label}<span className="flex size-9 items-center justify-center rounded-full bg-soft text-text"><Icon className="size-5" /></span></span>
                <b className="text-xl md:text-[26px]">{value}</b>{d}
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <h2 className="m-0 mb-4 text-lg font-bold">{tr("المبيعات", "Sales")}</h2>
              <div className="flex h-56 items-end gap-2" role="img" aria-label={tr("رسم المبيعات للفترة المختارة", "Sales chart for the selected period")}>
                {data.chart.map((b, i) => (
                  <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2" title={`${b.label}: ${formatPrice(b.value, lang)}`}>
                    <div className={`bar-grow w-full max-w-10 rounded-t-lg ${i === data.chart.length - 1 ? "bg-gold" : "bg-ink"}`} style={{ height: `${Math.max(2, (b.value / max) * 100)}%`, animationDelay: `${i * 30}ms` }} />
                    <span className="truncate text-[11px] text-muted">{b.label}</span>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <div className="mb-4 flex items-center justify-between"><h2 className="m-0 text-lg font-bold">{tr("الأكتر مبيعاً", "Best sellers")}</h2><Link href="/admin/reports" className="text-sm font-semibold text-gold-text underline underline-offset-4">{tr("الكل", "All")}</Link></div>
              {data.top.length ? (
                <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
                  {data.top.map((x) => (
                    <li key={x.name_en} className="flex flex-col gap-1.5">
                      <span className="flex justify-between gap-2 text-[15px]"><b className="truncate">{lang === "ar" ? x.name_ar : x.name_en}</b><span className="flex-none text-sm text-muted">{tr(`${x.qty} قطعة`, `${x.qty} pcs`)}</span></span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-soft"><span className="bar-grow-x block h-full rounded-full bg-gold" style={{ width: `${(x.qty / data.top[0].qty) * 100}%` }} /></span>
                    </li>
                  ))}
                </ol>
              ) : <p className="m-0 text-sm text-muted">{tr("مفيش مبيعات في الفترة دي لسه.", "No sales in this period yet.")}</p>}
            </Card>
          </div>
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="m-0 text-lg font-bold">{tr("الطلبات حسب المنصة", "Orders by platform")}</h2><p className="m-0 text-sm text-muted">{tr("من غير الطلبات الملغية، في الفترة المختارة", "Excluding cancelled orders, in the selected period")}</p></div>
              {data.liveCount > 0 && <span className="flex h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-soft" role="img" aria-label={tr("نسبة كل منصة", "Share per platform")}>{data.bySource.filter((x) => x.count).map((x) => <span key={x.k} className="h-full" style={{ width: `${(x.count / data.liveCount) * 100}%`, background: SOURCE_TONE[x.k].bar }} />)}</span>}
            </div>
            <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 xl:grid-cols-3">
              {data.bySource.map((x) => {
                const share = data.liveCount ? Math.round((x.count / data.liveCount) * 100) : 0;
                return (
                  <li key={x.k}>
                    <Link href={`/admin/orders?source=${x.k}`} className="flex items-center gap-3 rounded-2xl border border-line p-3.5 transition-colors hover:border-line-2 hover:bg-soft/50">
                      <SourceMark s={x.k} size="size-10" />
                      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span className="flex items-baseline justify-between gap-2"><b className="text-[15px]">{SOURCE_NAME[x.k][lang === "ar" ? 0 : 1]}</b><span className="text-sm"><b>{x.count}</b> <span className="text-muted">· {share}%</span></span></span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-soft"><span className="bar-grow-x block h-full rounded-full" style={{ width: `${share}%`, background: SOURCE_TONE[x.k].bar }} /></span>
                        <span className="text-xs text-muted">{formatPrice(x.sales, lang)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
