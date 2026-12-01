"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownTrayIcon, BanknotesIcon, ChartBarIcon, ClipboardDocumentListIcon, TruckIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import { useAdmin } from "@/components/admin/AdminShell";
import { btn, Card, Chips, downloadCsv, Empty, PageHead, Skeleton } from "@/components/admin/ui";
import { change, FOREVER, kpis, topProducts, windows, type OrderWithItems, type Period } from "@/components/admin/stats";

export default function Reports() {
  const { tr, lang } = useAdmin();
  const [orders, setOrders] = useState<OrderWithItems[] | null>(null);
  const [p, setP] = useState<Period>("30");

  useEffect(() => {
    void browserClient().from("orders").select("*, order_items(name_ar,name_en,qty,line_total)").order("created_at", { ascending: false }).limit(5000).then(({ data }) => setOrders((data ?? []) as OrderWithItems[]));
  }, []);

  const r = useMemo(() => {
    if (!orders) return null;
    const { start, prevStart } = windows(p);
    const now = kpis(orders, start, FOREVER);
    const prev = kpis(orders, prevStart, start);
    const gov = new Map<string, number>();
    now.list.filter((o) => o.status !== "cancelled").forEach((o) => gov.set(o.governorate, (gov.get(o.governorate) ?? 0) + Number(o.total)));
    const govs = [...gov.entries()].sort((a, b) => b[1] - a[1]);
    const top = govs.slice(0, 5);
    const rest = govs.slice(5).reduce((a, [, v]) => a + v, 0);
    if (rest) top.push([tr("محافظات أخرى", "Other governorates"), rest]);
    return { now, prev, govs: top, top: topProducts(now.list) };
  }, [orders, p, tr]);

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const delta = (a: number, b: number, invert = false) => {
    const c = change(a, b);
    const good = invert ? c <= 0 : c >= 0;
    return <span className={`text-xs font-semibold ${c === 0 ? "text-muted" : good ? "text-ok" : "text-sale"}`}>{c > 0 ? "▲" : c < 0 ? "▼" : ""} {pct(Math.abs(c))} <span className="font-normal text-muted">{tr("عن الفترة اللي فاتت", "vs previous period")}</span></span>;
  };

  function exportCsv() {
    if (!r) return;
    const rows: (string | number)[][] = [["order", "date", "status", "governorate", "total"]];
    r.now.list.forEach((o) => rows.push([o.order_number, o.created_at, o.status, o.governorate, o.total]));
    downloadCsv(`report-${p}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  const cards = r ? [
    { Icon: BanknotesIcon, label: tr("المبيعات", "Sales"), value: formatPrice(r.now.sales, lang), d: delta(r.now.sales, r.prev.sales) },
    { Icon: ClipboardDocumentListIcon, label: tr("الطلبات", "Orders"), value: r.now.count.toLocaleString(lang === "ar" ? "ar-EG" : "en"), d: delta(r.now.count, r.prev.count) },
    { Icon: ChartBarIcon, label: tr("متوسط قيمة الطلب", "Average order"), value: formatPrice(Math.round(r.now.aov), lang), d: delta(r.now.aov, r.prev.aov) },
    { Icon: TruckIcon, label: tr("نسبة الاستلام", "Delivery rate"), value: pct(r.now.delivered), d: delta(r.now.delivered, r.prev.delivered) },
    { Icon: XCircleIcon, label: tr("نسبة الإلغاء", "Cancellation rate"), value: pct(r.now.cancelled), d: delta(r.now.cancelled, r.prev.cancelled, true) },
  ] : [];
  const maxGov = Math.max(1, ...(r?.govs.map(([, v]) => v) ?? [1]));

  return (
    <>
      <PageHead title={tr("التقارير", "Reports")} actions={<button type="button" onClick={exportCsv} disabled={!r} className={btn.secondary}><ArrowDownTrayIcon className="size-[18px]" />{tr("تصدير CSV", "Export CSV")}</button>} />
      <div className="mb-5"><Chips label={tr("الفترة", "Period")} value={p} onChange={setP} items={[{ key: "today", label: tr("النهارده", "Today") }, { key: "7", label: tr("7 أيام", "7 days") }, { key: "30", label: tr("30 يوم", "30 days") }, { key: "365", label: tr("السنة دي", "This year") }]} /></div>
      {!r ? <Skeleton rows={4} /> : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-5">
            {cards.map(({ Icon, label, value, d }) => (
              <Card key={label} className="flex flex-col gap-2 !p-4 md:!p-5">
                <span className="flex items-center justify-between text-sm text-muted">{label}<span className="flex size-9 items-center justify-center rounded-full bg-soft text-text"><Icon className="size-5" /></span></span>
                <b className="text-xl md:text-2xl">{value}</b>{d}
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <h2 className="m-0 mb-4 text-lg font-bold">{tr("المبيعات حسب المحافظة", "Sales by governorate")}</h2>
              {r.govs.length ? (
                <ul className="m-0 flex list-none flex-col gap-3 p-0">
                  {r.govs.map(([g, v]) => (
                    <li key={g} className="flex flex-col gap-1.5">
                      <span className="flex justify-between text-sm"><b>{g}</b><span className="text-muted">{formatPrice(v, lang)}</span></span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-soft"><span className="bar-grow-x block h-full rounded-full bg-ink" style={{ width: `${(v / maxGov) * 100}%` }} /></span>
                    </li>
                  ))}
                </ul>
              ) : <Empty title={tr("مفيش مبيعات في الفترة دي", "No sales in this period")} />}
            </Card>
            <Card>
              <h2 className="m-0 mb-4 text-lg font-bold">{tr("الأكتر مبيعاً", "Best sellers")}</h2>
              {r.top.length ? (
                <ol className="m-0 flex list-none flex-col gap-3 p-0">
                  {r.top.map((x, i) => (
                    <li key={x.name_en} className="flex items-center gap-3 text-[15px]">
                      <span className="w-5 text-center font-bold text-muted">{i + 1}</span>
                      <b className="min-w-0 flex-1 truncate">{lang === "ar" ? x.name_ar : x.name_en}</b>
                      <span className="text-sm text-muted">{tr(`${x.qty} قطعة`, `${x.qty} pcs`)}</span>
                      <span className="w-24 text-end text-sm font-semibold">{formatPrice(x.total, lang)}</span>
                    </li>
                  ))}
                </ol>
              ) : <Empty title={tr("مفيش مبيعات في الفترة دي", "No sales in this period")} />}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
