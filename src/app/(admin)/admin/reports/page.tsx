"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BanknotesIcon, ChartBarIcon, ChatBubbleOvalLeftIcon, ClipboardDocumentListIcon, DocumentArrowDownIcon, ExclamationTriangleIcon, InformationCircleIcon, TableCellsIcon, TicketIcon,
} from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import { useAdmin } from "@/components/admin/AdminShell";
import { btn, Card, Chips, Empty, PageHead, Skeleton, statusLabel, useToast } from "@/components/admin/ui";
import { SOURCE_NAME, SourceMark } from "@/components/admin/OrderSource";
import {
  byGov, bySource, change, customers, daily, heat, ops, productStats, promos, runout, stale, summary, type RLog, type ROrder, type RProduct, type RVariant, returns } from "@/components/admin/reportData";
import { net, counts } from "@/lib/pricing";

type Period = "today" | "7" | "30" | "90" | "365" | "custom";
const DAY = 86_400_000;
const SECTIONS = [["sum", "الملخص", "Summary"], ["src", "منين الطلبات", "Where orders come from"], ["prod", "المنتجات", "Products"], ["ops", "الطلبات والتشغيل", "Orders & operations"], ["cust", "العملاء", "Customers"], ["promo", "العروض والكوبونات", "Offers & coupons"]] as const;

function Spark({ data, color = "#16212A" }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  const max = Math.max(1, ...data), min = Math.min(0, ...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - ((v - min) / (max - min || 1)) * 26}`).join(" ");
  return <svg aria-hidden="true" viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

function Section({ id, title, sub, children }: { id: string; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="flex scroll-mt-40 flex-col gap-4">
      <div><h2 id={`${id}-h`} className="m-0 text-xl font-bold">{title}</h2>{sub && <p className="m-0 text-sm text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}

const Bar = ({ v, max, color = "#16212A" }: { v: number; max: number; color?: string }) => <span className="h-2 overflow-hidden rounded-full bg-soft"><span className="bar-grow-x block h-full rounded-full" style={{ width: `${max ? (v / max) * 100 : 0}%`, background: color }} /></span>;

export default function Reports() {
  const { tr, lang } = useAdmin();
  const toast = useToast();
  const [data, setData] = useState<{ orders: ROrder[]; variants: RVariant[]; products: RProduct[]; costs: Map<string, number>; logs: RLog[]; at: number } | null>(null);
  const [p, setP] = useState<Period>("30");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [compare, setCompare] = useState(true);
  const [prodBy, setProdBy] = useState<"qty" | "sales">("qty");
  const [busy, setBusy] = useState<"" | "pdf" | "xlsx">("");
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sb = browserClient();
    void Promise.all([
      sb.from("orders").select("*, order_items(product_id,variant_id,name_ar,name_en,variant_label,qty,line_total,returned_qty)").order("created_at", { ascending: false }).limit(5000),
      sb.from("variants").select("id,stock,size_ar,size_en,color_ar,color_en,product_id,products(name_ar,name_en,is_active)").order("stock").limit(400),
      sb.from("products").select("id,name_ar,name_en,is_active,created_at"),
      sb.from("product_costs").select("product_id,cost"),
      sb.from("admin_logs").select("entity_id,created_at,changes").eq("entity", "orders").eq("action", "update").order("created_at").limit(5000),
    ]).then(([o, v, pr, c, l]) => setData({
      orders: (o.data ?? []) as ROrder[], variants: (v.data ?? []) as unknown as RVariant[], products: (pr.data ?? []) as RProduct[],
      costs: new Map(((c.data ?? []) as { product_id: string; cost: number }[]).map((x) => [x.product_id, Number(x.cost)])), logs: (l.data ?? []) as RLog[], at: Date.now(),
    }));
  }, []);

  const win = useMemo(() => {
    const now = new Date(data?.at ?? 0);
    let a: Date, b = new Date(now.getTime() + 1);
    if (p === "custom" && from && to) { a = new Date(`${from}T00:00:00`); b = new Date(new Date(`${to}T00:00:00`).getTime() + DAY); }
    else if (p === "today" || p === "custom") { a = new Date(now); a.setHours(0, 0, 0, 0); }
    else a = new Date(now.getTime() - Number(p) * DAY);
    const len = b.getTime() - a.getTime();
    return { from: a, to: b, prevFrom: new Date(a.getTime() - len), now };
  }, [p, from, to, data?.at]);

  const r = useMemo(() => {
    if (!data) return null;
    const { orders, costs } = data;
    const cur = summary(orders, win.from, win.to, costs);
    const prev = summary(orders, win.prevFrom, win.from, costs);
    const live = (os: ROrder[]) => os.filter((o) => counts(o));
    return {
      cur, prev,
      spark: {
        sales: daily(orders, win.from, win.to, (os) => live(os).reduce((a, o) => a + net(o), 0)),
        orders: daily(orders, win.from, win.to, (os) => os.length),
        profit: daily(orders, win.from, win.to, (os) => summary(os, new Date(0), new Date(8.64e15), costs).profit),
        aov: daily(orders, win.from, win.to, (os) => { const l = live(os); return l.length ? l.reduce((a, o) => a + net(o), 0) / l.length : 0; }),
      },
      src: bySource(cur.ok), gov: byGov(cur.ok), heat: heat(cur.list),
      prod: productStats(cur.ok), runout: runout(data.variants, orders, win.now), stale: stale(data.products, orders, win.now),
      ops: ops(cur.list, data.logs), cust: customers(orders, win.from, win.to, win.now), promo: promos(cur.ok), ret: returns(cur.list),
    };
  }, [data, win]);

  const fmtN = (n: number) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en");
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const money = (v: number) => formatPrice(Math.round(v), lang);
  const dur = (ms: number | null) => ms === null ? "—" : ms < DAY ? tr(`${Math.max(1, Math.round(ms / 3_600_000))} ساعة`, `${Math.max(1, Math.round(ms / 3_600_000))} h`) : tr(`${(ms / DAY).toFixed(1)} يوم`, `${(ms / DAY).toFixed(1)} days`);
  const delta = (a: number, b: number, invert = false) => {
    if (!compare) return null;
    const c = change(a, b);
    const good = invert ? c <= 0 : c >= 0;
    return <span className={`text-xs font-semibold ${c === 0 ? "text-muted" : good ? "text-ok" : "text-sale"}`}>{c > 0 ? "▲" : c < 0 ? "▼" : "•"} {pct(Math.abs(c))} <span className="font-normal text-muted">{tr("عن الفترة اللي قبلها", "vs previous period")}</span></span>;
  };
  const periodName = p === "custom" && from && to ? `${from} → ${to}` : ({ today: tr("النهارده", "Today"), "7": tr("آخر 7 أيام", "Last 7 days"), "30": tr("آخر 30 يوم", "Last 30 days"), "90": tr("آخر 90 يوم", "Last 90 days"), "365": tr("آخر سنة", "Last 12 months"), custom: tr("النهارده", "Today") })[p];
  const days = lang === "ar" ? ["السبت", "الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة"] : ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

  async function exportPdf() {
    if (!sheet.current) return;
    setBusy("pdf");
    try {
      const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      const el = sheet.current;
      const png = await toPng(el, { pixelRatio: 1.6, backgroundColor: "#F7F6F3", cacheBust: true, filter: (n) => !(n instanceof HTMLElement && n.dataset.noPrint) });
      const pdf = new jsPDF({ unit: "pt", format: "a4" });
      const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
      const imgH = (el.scrollHeight / el.scrollWidth) * W;
      for (let y = 0, i = 0; y < imgH; y += H, i++) { if (i) pdf.addPage(); pdf.addImage(png, "PNG", 0, -y, W, imgH); }
      pdf.save(`alnajaar-report-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch { toast(tr("مقدرناش نعمل الـ PDF. جرّبي تاني.", "Couldn't create the PDF. Try again."), "err"); }
    setBusy("");
  }

  async function exportXlsx() {
    if (!r) return;
    setBusy("xlsx");
    try {
      const { default: ExcelJS } = await import("exceljs");
      const wb = new ExcelJS.Workbook();
      const add = (name: string, cols: string[], rows: (string | number)[][]) => {
        const ws = wb.addWorksheet(name, { views: [{ rightToLeft: lang === "ar" }] });
        ws.addRow(cols).font = { bold: true };
        rows.forEach((x) => ws.addRow(x));
        ws.columns.forEach((c) => { c.width = 20; });
      };
      add(tr("الملخص", "Summary"), [tr("المؤشر", "Metric"), periodName, tr("الفترة اللي قبلها", "Previous")], [
        [tr("المبيعات", "Sales"), r.cur.sales, r.prev.sales], [tr("صافي الربح", "Net profit"), r.cur.profit, r.prev.profit], [tr("الطلبات", "Orders"), r.cur.orders, r.prev.orders],
        [tr("متوسط الطلب", "Average order"), Math.round(r.cur.aov), Math.round(r.prev.aov)], [tr("الخصومات", "Discounts"), r.cur.discounts, r.prev.discounts], [tr("الشحن", "Delivery"), r.cur.shipping, r.prev.shipping],
      ]);
      add(tr("الطلبات", "Orders"), ["#", tr("التاريخ", "Date"), tr("العميل", "Customer"), tr("الموبايل", "Mobile"), tr("المحافظة", "Governorate"), tr("المنصة", "Platform"), tr("الحالة", "Status"), tr("الخصم", "Discount"), tr("الشحن", "Delivery"), tr("الإجمالي", "Total")],
        r.cur.list.map((o) => [o.order_number, new Date(o.created_at).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB"), o.customer_name, o.phone, o.governorate, SOURCE_NAME[o.source ?? "website"][lang === "ar" ? 0 : 1], statusLabel(o.status, tr), Number(o.discount ?? 0), Number(o.shipping), net(o)]));
      add(tr("المنتجات", "Products"), [tr("المنتج", "Product"), tr("القطع", "Pieces"), tr("المبيعات", "Sales")], [...r.prod.all].sort((a, b) => b.qty - a.qty).map((x) => [lang === "ar" ? x.name_ar : x.name_en, x.qty, x.sales]));
      add(tr("المنصات", "Platforms"), [tr("المنصة", "Platform"), tr("الطلبات", "Orders"), tr("المبيعات", "Sales"), tr("متوسط الطلب", "Average order")], r.src.map((x) => [SOURCE_NAME[x.k][lang === "ar" ? 0 : 1], x.n, x.sales, Math.round(x.aov)]));
      add(tr("المحافظات", "Governorates"), [tr("المحافظة", "Governorate"), tr("الطلبات", "Orders"), tr("المبيعات", "Sales"), tr("الشحن", "Delivery")], r.gov.map((x) => [x.g, x.n, x.sales, x.ship]));
      add(tr("العملاء", "Customers"), [tr("العميل", "Customer"), tr("الموبايل", "Mobile"), tr("الطلبات", "Orders"), tr("إجمالي الشراء", "Spent")], r.cust.top.map((x) => [x.name, x.phone, x.n, x.spent]));
      add(tr("الكوبونات", "Coupons"), [tr("الكود", "Code"), tr("الاستخدام", "Uses"), tr("المبيعات", "Sales"), tr("الخصم", "Discount")], r.promo.map((x) => [x.code || tr("عروض تلقائية", "Automatic offers"), x.uses, x.sales, x.discount]));
      const buf = await wb.xlsx.writeBuffer();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      a.download = `alnajaar-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch { toast(tr("مقدرناش نعمل ملف الإكسل. جرّبي تاني.", "Couldn't create the Excel file. Try again."), "err"); }
    setBusy("");
  }

  const maxHeat = r ? Math.max(1, ...r.heat.flat()) : 1;
  const prodTop = r ? [...r.prod.all].sort((a, b) => b[prodBy] - a[prodBy]) : [];
  const funnel = r ? ([["new", r.ops.reached.new], ["packed", r.ops.reached.packed], ["shipped", r.ops.reached.shipped], ["delivered", r.ops.reached.delivered]] as const) : [];

  return (
    <>
      <PageHead title={tr("التقارير", "Reports")} sub={periodName} actions={<>
        <button type="button" onClick={exportXlsx} disabled={!r || !!busy} className={btn.secondary}><TableCellsIcon className="size-[18px]" />{busy === "xlsx" ? tr("بنجهّز…", "Preparing…") : "Excel"}</button>
        <button type="button" onClick={exportPdf} disabled={!r || !!busy} className={btn.primary}><DocumentArrowDownIcon className="size-[18px]" />{busy === "pdf" ? tr("بنجهّز…", "Preparing…") : "PDF"}</button>
      </>} />

      <div className="sticky top-[61px] z-20 -mx-4 mb-5 flex flex-col gap-3 border-b border-line bg-[#F7F6F3]/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <Chips label={tr("الفترة", "Period")} value={p} onChange={setP} items={[{ key: "today", label: tr("النهارده", "Today") }, { key: "7", label: tr("7 أيام", "7 days") }, { key: "30", label: tr("30 يوم", "30 days") }, { key: "90", label: tr("90 يوم", "90 days") }, { key: "365", label: tr("سنة", "Year") }, { key: "custom", label: tr("من تاريخ لتاريخ", "Date range") }]} />
          {p === "custom" && (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-2">{tr("من", "From")}<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-10 rounded-xl border-[1.5px] border-line bg-white px-2" /></label>
              <label className="flex items-center gap-2">{tr("لـ", "To")}<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-10 rounded-xl border-[1.5px] border-line bg-white px-2" /></label>
            </span>
          )}
          <label className="ms-auto flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} className="size-5 accent-ink" />{tr("مقارنة بالفترة اللي قبلها", "Compare with previous period")}</label>
        </div>
        <nav aria-label={tr("أجزاء التقرير", "Report sections")} className="no-scrollbar flex gap-1 overflow-x-auto">
          {SECTIONS.map(([id, ar, en]) => <a key={id} href={`#${id}`} className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-sm font-semibold text-muted hover:bg-white hover:text-text">{lang === "ar" ? ar : en}</a>)}
        </nav>
      </div>

      {!r ? <Skeleton rows={6} /> : (
        <div ref={sheet} className="flex flex-col gap-10 bg-[#F7F6F3]">
          {/* 1 — summary */}
          <Section id="sum" title={tr("الملخص", "Summary")} sub={tr("الطلبات الملغية مش داخلة في المبيعات والربح", "Cancelled orders are left out of sales and profit")}>
            <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
              {[
                { Icon: BanknotesIcon, label: tr("المبيعات", "Sales"), value: money(r.cur.sales), d: delta(r.cur.sales, r.prev.sales), s: r.spark.sales, c: "#16212A" },
                { Icon: ChartBarIcon, label: tr("صافي الربح", "Net profit"), value: r.cur.costed ? money(r.cur.profit) : "—", d: r.cur.costed ? delta(r.cur.profit, r.prev.profit) : null, s: r.spark.profit, c: "#1E6B3A" },
                { Icon: ClipboardDocumentListIcon, label: tr("الطلبات", "Orders"), value: fmtN(r.cur.orders), d: delta(r.cur.orders, r.prev.orders), s: r.spark.orders, c: "#B8913F" },
                { Icon: TicketIcon, label: tr("متوسط قيمة الطلب", "Average order"), value: money(r.cur.aov), d: delta(r.cur.aov, r.prev.aov), s: r.spark.aov, c: "#3A4450" },
              ].map(({ Icon, label, value, d, s, c }) => (
                <Card key={label} className="flex flex-col gap-1.5 !p-4 md:!p-5">
                  <span className="flex items-center justify-between text-sm text-muted">{label}<span className="flex size-9 items-center justify-center rounded-full bg-soft text-text"><Icon className="size-5" /></span></span>
                  <b className="text-xl md:text-[26px]">{value}</b>{d}<Spark data={s} color={c} />
                </Card>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-2xl bg-white px-4 py-3 text-sm">
              <span>{tr("الخصومات", "Discounts")}: <b>{money(r.cur.discounts)}</b></span>
              <span>{tr("الشحن المحصّل", "Delivery collected")}: <b>{money(r.cur.shipping)}</b></span>
              {r.cur.uncosted > 0 && <span className="flex items-center gap-1.5 font-semibold text-[#7A5300]"><InformationCircleIcon className="size-[18px]" />{tr(`${fmtN(r.cur.uncosted)} قطعة من غير تكلفة مش داخلة في الربح — `, `${fmtN(r.cur.uncosted)} pieces have no cost and are left out of profit — `)}<Link href="/admin/products" className="underline underline-offset-2">{tr("ضيفي «تكلفة القطعة» في المنتجات", "add “Unit cost” in products")}</Link></span>}
            </div>
          </Section>

          {/* 2 — sources */}
          <Section id="src" title={tr("منين بتيجي الطلبات؟", "Where do orders come from?")}>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <h3 className="m-0 mb-4 text-base font-bold">{tr("المنصات", "Platforms")}</h3>
                {r.src.length ? (
                  <table className="w-full border-collapse text-sm">
                    <thead className="text-muted"><tr>{[tr("المنصة", "Platform"), tr("الطلبات", "Orders"), tr("المبيعات", "Sales"), tr("متوسط الطلب", "Avg. order")].map((h) => <th key={h} scope="col" className="pb-2 text-start font-semibold">{h}</th>)}</tr></thead>
                    <tbody>{r.src.map((x) => <tr key={x.k} className="border-t border-line"><td className="py-2.5"><span className="flex items-center gap-2"><SourceMark s={x.k} />{SOURCE_NAME[x.k][lang === "ar" ? 0 : 1]}</span></td><td>{fmtN(x.n)} <span className="text-muted">· {pct(x.n / r.cur.ok.length)}</span></td><td className="font-semibold">{money(x.sales)}</td><td>{money(x.aov)}</td></tr>)}</tbody>
                  </table>
                ) : <Empty title={tr("مفيش طلبات في الفترة دي", "No orders in this period")} />}
              </Card>
              <Card>
                <h3 className="m-0 mb-4 text-base font-bold">{tr("المحافظات", "Governorates")}</h3>
                {r.gov.length ? (
                  <ul className="m-0 flex list-none flex-col gap-3 p-0">
                    {r.gov.slice(0, 8).map((x) => (
                      <li key={x.g} className="flex flex-col gap-1.5">
                        <span className="flex justify-between gap-2 text-sm"><b>{x.g}</b><span className="text-muted">{tr(`${fmtN(x.n)} طلب · ${money(x.sales)} · شحن ${money(x.ship)}`, `${fmtN(x.n)} orders · ${money(x.sales)} · delivery ${money(x.ship)}`)}</span></span>
                        <Bar v={x.n} max={r.gov[0].n} />
                      </li>
                    ))}
                  </ul>
                ) : <Empty title={tr("مفيش طلبات في الفترة دي", "No orders in this period")} />}
              </Card>
            </div>
            <Card>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><h3 className="m-0 text-base font-bold">{tr("إمتى الناس بتطلب؟", "When do people order?")}</h3><p className="m-0 text-sm text-muted">{tr("كل مربع = عدد الطلبات في الساعة دي. الأغمق = أكتر.", "Each square = orders in that hour. Darker = more.")}</p></div>
                <span className="flex items-center gap-1.5 text-xs text-muted">{tr("أقل", "Less")}{[0.1, 0.35, 0.6, 0.85].map((o) => <span key={o} className="size-3.5 rounded" style={{ background: `rgba(184,145,63,${o})` }} />)}{tr("أكتر", "More")}</span></div>
              <div className="overflow-x-auto">
                <table className="border-separate border-spacing-1 text-[11px]" role="grid" aria-label={tr("الطلبات حسب اليوم والساعة", "Orders by day and hour")}>
                  <thead><tr><th />{Array.from({ length: 24 }, (_, h) => <th key={h} scope="col" className="w-6 font-normal text-muted">{h % 3 === 0 ? h : ""}</th>)}</tr></thead>
                  <tbody>{r.heat.map((row, d) => <tr key={d}><th scope="row" className="pe-2 text-start font-semibold whitespace-nowrap">{days[d]}</th>{row.map((n, h) => <td key={h} title={tr(`${days[d]} ${h}:00 — ${n} طلب`, `${days[d]} ${h}:00 — ${n} orders`)} className="size-6 rounded" style={{ background: n ? `rgba(184,145,63,${0.12 + (n / maxHeat) * 0.88})` : "#EFEBE2" }}><span className="sr-only">{n}</span></td>)}</tr>)}</tbody>
                </table>
              </div>
            </Card>
          </Section>

          {/* 3 — products */}
          <Section id="prod" title={tr("المنتجات", "Products")}>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h3 className="m-0 text-base font-bold">{tr("الأكتر مبيعاً", "Best sellers")}</h3><Chips label={tr("ترتيب حسب", "Sort by")} value={prodBy} onChange={setProdBy} items={[{ key: "qty", label: tr("بالقطع", "Pieces") }, { key: "sales", label: tr("بالفلوس", "Money") }]} /></div>
                {prodTop.length ? <ol className="m-0 flex list-none flex-col gap-3 p-0">{prodTop.slice(0, 6).map((x, i) => <li key={x.id} className="flex flex-col gap-1.5"><span className="flex items-center gap-3 text-sm"><span className="w-4 text-center font-bold text-muted">{i + 1}</span><b className="min-w-0 flex-1 truncate">{lang === "ar" ? x.name_ar : x.name_en}</b><span className="text-muted">{tr(`${fmtN(x.qty)} قطعة`, `${fmtN(x.qty)} pcs`)}</span><span className="w-24 text-end font-semibold">{money(x.sales)}</span></span><Bar v={x[prodBy]} max={prodTop[0][prodBy]} color="#B8913F" /></li>)}</ol> : <Empty title={tr("مفيش مبيعات في الفترة دي", "No sales in this period")} />}
                {prodTop.length > 6 && <><h4 className="m-0 mt-5 mb-2 text-sm font-bold text-muted">{tr("الأقل مبيعاً", "Lowest sellers")}</h4><ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">{prodTop.slice(-3).reverse().map((x) => <li key={x.id} className="flex justify-between gap-2"><span className="truncate">{lang === "ar" ? x.name_ar : x.name_en}</span><span className="text-muted">{tr(`${fmtN(x.qty)} قطعة`, `${fmtN(x.qty)} pcs`)}</span></li>)}</ul></>}
              </Card>
              <Card>
                <h3 className="m-0 mb-1 text-base font-bold">{tr("المقاسات والألوان المطلوبة", "Sizes and colours in demand")}</h3>
                <p className="m-0 mb-4 text-sm text-muted">{tr("تساعدك تقرري تصنّعي إيه الدفعة الجاية", "Helps decide what to make next")}</p>
                <div className="grid grid-cols-2 gap-5">
                  {([[tr("المقاسات", "Sizes"), r.prod.sizes], [tr("الألوان", "Colours"), r.prod.colors]] as const).map(([t, list]) => (
                    <div key={t}><h4 className="m-0 mb-2 text-sm font-bold">{t}</h4>{list.length ? <ul className="m-0 flex list-none flex-col gap-2 p-0">{list.slice(0, 6).map(([k, n]) => <li key={k} className="flex flex-col gap-1"><span className="flex justify-between gap-2 text-sm"><span className="truncate">{k}</span><b>{fmtN(n)}</b></span><Bar v={n} max={list[0][1]} /></li>)}</ul> : <p className="m-0 text-sm text-muted">—</p>}</div>
                  ))}
                </div>
              </Card>
              <Card>
                <h3 className="m-0 mb-1 flex items-center gap-2 text-base font-bold"><ExclamationTriangleIcon className="size-5 text-sale" />{tr("هيخلص قريب", "Running out soon")}</h3>
                <p className="m-0 mb-4 text-sm text-muted">{tr("التوقّع محسوب على سرعة البيع في آخر 30 يوم", "Estimated from the last 30 days' pace")}</p>
                {r.runout.length ? <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">{r.runout.map((v) => <li key={v.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="flex min-w-0 flex-col"><b className="truncate">{lang === "ar" ? v.products?.name_ar : v.products?.name_en}</b><span className="text-muted">{lang === "ar" ? `${v.size_ar} · ${v.color_ar}` : `${v.size_en} · ${v.color_en}`} · {tr(`فاضل ${fmtN(v.stock)}`, `${v.stock} left`)}</span></span><span className={`flex-none rounded-full px-2.5 py-1 text-xs font-bold ${v.stock === 0 ? "bg-[#F8E3DD] text-[#8E3420]" : v.days !== null && v.days <= 7 ? "bg-[#FBEFD5] text-[#7A5300]" : "bg-soft text-text"}`}>{v.stock === 0 ? tr("خلص", "Sold out") : v.days !== null ? tr(`خلال ${v.days} يوم`, `in ${v.days} days`) : tr("مخزون قليل", "Low stock")}</span></li>)}</ul> : <p className="m-0 text-sm text-muted">{tr("مفيش حاجة هتخلص قريب.", "Nothing is about to run out.")}</p>}
              </Card>
              <Card>
                <h3 className="m-0 mb-1 text-base font-bold">{tr("منتجات راكدة", "Slow movers")}</h3>
                <p className="m-0 mb-4 text-sm text-muted">{tr("معروضة ومحدش اشتراها من 30 يوم — ممكن عرض عليها", "Live, but nobody bought them in 30 days — maybe put them on offer")}</p>
                {r.stale.length ? <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{r.stale.slice(0, 14).map((x) => <li key={x.id} className="rounded-full bg-soft px-3 py-1.5 text-sm">{lang === "ar" ? x.name_ar : x.name_en}</li>)}</ul> : <p className="m-0 text-sm text-muted">{tr("كل المنتجات بتتباع.", "Every product is selling.")}</p>}
                {r.stale.length > 0 && <Link href="/admin/offers" className={`${btn.secondary} mt-4`} data-no-print="1"><TicketIcon className="size-[18px]" />{tr("عمل عرض", "Create an offer")}</Link>}
              </Card>
            </div>
          </Section>

          {/* 4 — operations */}
          <Section id="ops" title={tr("الطلبات والتشغيل", "Orders & operations")}>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <h3 className="m-0 mb-4 text-base font-bold">{tr("الطلب وصل لحد فين؟", "How far orders get")}</h3>
                <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {funnel.map(([s, n]) => <li key={s} className="flex items-center gap-3 text-sm"><span className="w-24 flex-none font-semibold">{statusLabel(s, tr)}</span><span className="relative h-8 flex-1 overflow-hidden rounded-lg bg-soft"><span className="bar-grow-x absolute inset-y-0 start-0 rounded-lg bg-ink" style={{ width: `${funnel[0][1] ? (n / funnel[0][1]) * 100 : 0}%` }} /><span className="absolute inset-y-0 start-2 flex items-center font-bold text-white mix-blend-difference">{fmtN(n)}</span></span><span className="w-12 text-end text-muted">{funnel[0][1] ? pct(n / funnel[0][1]) : "—"}</span></li>)}
                </ol>
                <p className="m-0 mt-4 text-sm">{tr("نسبة الإلغاء: ", "Cancellation rate: ")}<b className="text-sale">{pct(r.ops.cancelRate)}</b> <span className="text-muted">({fmtN(r.ops.cancelled)})</span></p>
              </Card>
              <Card>
                <h3 className="m-0 mb-4 text-base font-bold">{tr("أسباب الإلغاء", "Cancellation reasons")}</h3>
                {r.ops.reasons.length ? <ul className="m-0 flex list-none flex-col gap-3 p-0">{r.ops.reasons.slice(0, 6).map(([k, n]) => <li key={k} className="flex flex-col gap-1.5"><span className="flex justify-between gap-2 text-sm"><span>{k}</span><b>{fmtN(n)}</b></span><Bar v={n} max={r.ops.reasons[0][1]} color="#B4462B" /></li>)}</ul> : <p className="m-0 text-sm text-muted">{tr("مفيش إلغاء في الفترة دي.", "No cancellations in this period.")}</p>}
              </Card>
              <Card>
                <h3 className="m-0 mb-4 text-base font-bold">{tr("المرتجعات", "Returns")}</h3>
                <dl className="m-0 grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-soft p-3.5"><dt className="text-sm text-muted">{tr("طلبات رجعت", "Orders")}</dt><dd className="m-0 text-2xl font-bold">{fmtN(r.ret.n)}</dd><span className="text-xs text-muted">{tr(`${fmtN(r.ret.pieces)} قطعة`, `${fmtN(r.ret.pieces)} pieces`)}</span></div>
                  <div className="rounded-xl bg-soft p-3.5"><dt className="text-sm text-muted">{tr("اترد للعملاء", "Refunded")}</dt><dd className="m-0 text-2xl font-bold text-[#5B2A9D]">{money(r.ret.refunded)}</dd></div>
                  <div className="rounded-xl bg-soft p-3.5"><dt className="text-sm text-muted">{tr("نسبة المرتجع", "Return rate")}</dt><dd className="m-0 text-2xl font-bold">{pct(r.ret.rate)}</dd><span className="text-xs text-muted">{tr("من اللي اتسلّم", "of delivered")}</span></div>
                </dl>
                {r.ret.n ? <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div><h4 className="m-0 mb-2 text-sm font-bold">{tr("الأسباب", "Reasons")}</h4><ul className="m-0 flex list-none flex-col gap-2.5 p-0">{r.ret.reasons.slice(0, 5).map(([k, n]) => <li key={k} className="flex flex-col gap-1.5"><span className="flex justify-between gap-2 text-sm"><span>{k}</span><b>{fmtN(n)}</b></span><Bar v={n} max={r.ret.reasons[0][1]} color="#5B2A9D" /></li>)}</ul></div>
                  <div><h4 className="m-0 mb-2 text-sm font-bold">{tr("أكتر منتجات بترجع", "Most returned")}</h4><ul className="m-0 flex list-none flex-col gap-2 p-0">{r.ret.products.map((p) => <li key={p.name_en} className="flex justify-between gap-2 text-sm"><span className="truncate">{lang === "ar" ? p.name_ar : p.name_en}</span><b>×{fmtN(p.qty)}</b></li>)}</ul></div>
                </div> : <p className="m-0 mt-4 text-sm text-muted">{tr("مفيش مرتجعات في الفترة دي.", "No returns in this period.")}</p>}
              </Card>
              <Card>
                <h3 className="m-0 mb-4 text-base font-bold">{tr("سرعة التنفيذ", "Speed")}</h3>
                <dl className="m-0 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-soft p-3.5"><dt className="text-sm text-muted">{tr("من الطلب للشحن", "Order → shipped")}</dt><dd className="m-0 text-2xl font-bold">{dur(r.ops.toShip)}</dd></div>
                  <div className="rounded-xl bg-soft p-3.5"><dt className="text-sm text-muted">{tr("من الشحن للتسليم", "Shipped → delivered")}</dt><dd className="m-0 text-2xl font-bold">{dur(r.ops.toDeliver)}</dd></div>
                </dl>
                <p className="m-0 mt-3 text-xs text-muted">{r.ops.timedN ? tr(`محسوبة من ${fmtN(r.ops.timedN)} طلب في سجل النشاط`, `Based on ${fmtN(r.ops.timedN)} orders in the activity log`) : tr("بتتحسب من سجل النشاط، فهتبدأ تظهر مع الطلبات اللي حالتها هتتغيّر من النهارده.", "Calculated from the activity log, so it fills in as order statuses change from today.")}</p>
              </Card>
              <Card>
                <h3 className="m-0 mb-1 text-base font-bold">{tr("هل تأكيد الواتساب بيفرق؟", "Does WhatsApp confirmation help?")}</h3>
                <p className="m-0 mb-4 text-sm text-muted">{tr(`${pct(r.ops.confirmedShare)} من الطلبات اتأكدت`, `${pct(r.ops.confirmedShare)} of orders were confirmed`)}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-ok-bg p-3.5"><span className="text-sm text-ok">{tr("إلغاء المتأكد", "Cancelled, confirmed")}</span><b className="block text-2xl text-ok">{pct(r.ops.cancelConfirmed)}</b><span className="text-xs text-muted">{tr(`من ${fmtN(r.ops.confN)} طلب`, `of ${fmtN(r.ops.confN)}`)}</span></div>
                  <div className="rounded-xl bg-[#FBEFD5] p-3.5"><span className="text-sm text-[#7A5300]">{tr("إلغاء اللي ما اتأكدش", "Cancelled, not confirmed")}</span><b className="block text-2xl text-[#7A5300]">{pct(r.ops.cancelUnconfirmed)}</b><span className="text-xs text-muted">{tr(`من ${fmtN(r.ops.unconfN)} طلب`, `of ${fmtN(r.ops.unconfN)}`)}</span></div>
                </div>
              </Card>
            </div>
          </Section>

          {/* 5 — customers */}
          <Section id="cust" title={tr("العملاء", "Customers")}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <Card className="!p-4"><span className="text-sm text-muted">{tr("عملاء جداد", "New customers")}</span><b className="block text-2xl">{fmtN(r.cust.fresh)}</b></Card>
              <Card className="!p-4"><span className="text-sm text-muted">{tr("عملاء رجعوا تاني", "Returning customers")}</span><b className="block text-2xl">{fmtN(r.cust.back)}</b></Card>
              <Card className="col-span-2 !p-4 md:col-span-1"><span className="text-sm text-muted">{tr("نسبة اللي طلبوا أكتر من مرة (من الأول)", "Customers who ordered more than once (all time)")}</span><b className="block text-2xl">{pct(r.cust.repeatRate)}</b></Card>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <h3 className="m-0 mb-4 text-base font-bold">{tr("أعلى 10 عملاء", "Top 10 customers")}</h3>
                <ol className="m-0 flex list-none flex-col divide-y divide-line p-0">{r.cust.top.map((c, i) => <li key={c.phone} className="flex items-center gap-3 py-2.5 text-sm"><span className="w-4 text-center font-bold text-muted">{i + 1}</span><span className="flex min-w-0 flex-1 flex-col"><b className="truncate">{c.name}</b><span className="text-muted">{c.gov} · {tr(`${fmtN(c.n)} طلب`, `${fmtN(c.n)} orders`)}</span></span><b>{money(c.spent)}</b></li>)}</ol>
              </Card>
              <Card>
                <h3 className="m-0 mb-1 text-base font-bold">{tr("عملاء ما طلبوش من 3 شهور", "Customers quiet for 3 months")}</h3>
                <p className="m-0 mb-3 text-sm text-muted">{tr("ابعتيلهم عرض يرجّعهم", "Send them an offer to bring them back")}</p>
                {r.cust.dormant.length ? <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">{r.cust.dormant.map((c) => <li key={c.phone} className="flex items-center gap-3 py-2.5 text-sm"><span className="flex min-w-0 flex-1 flex-col"><b className="truncate">{c.name}</b><span className="text-muted">{tr(`آخر طلب ${new Date(c.last).toLocaleDateString("ar-EG")}`, `Last order ${new Date(c.last).toLocaleDateString("en-GB")}`)} · {money(c.spent)}</span></span><a data-no-print="1" href={`https://wa.me/2${c.phone}?text=${encodeURIComponent(tr(`أهلاً ${c.name}، وحشتنا! عندنا عرض مخصوص ليك في النجار`, `Hi ${c.name}, we miss you! We have a special offer for you at Alnajaar.`))}`} target="_blank" rel="noreferrer" aria-label={tr(`رسالة واتساب لـ ${c.name}`, `WhatsApp ${c.name}`)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-wa px-3.5 text-sm font-semibold text-white"><ChatBubbleOvalLeftIcon className="size-[18px]" />{tr("رسالة", "Message")}</a></li>)}</ul> : <p className="m-0 text-sm text-muted">{tr("مفيش عملاء غايبين — كويس!", "No quiet customers — nice!")}</p>}
              </Card>
            </div>
          </Section>

          {/* 6 — promos */}
          <Section id="promo" title={tr("العروض والكوبونات", "Offers & coupons")} sub={tr("كل كوبون جاب مبيعات قد إيه وكلّف خصم قد إيه", "What each coupon brought in, and what it cost in discounts")}>
            <Card className="!p-0 overflow-hidden">
              {r.promo.length ? (
                <table className="w-full border-collapse text-[15px]">
                  <thead className="bg-soft text-sm text-muted"><tr>{[tr("الكوبون / العرض", "Coupon / offer"), tr("الاستخدام", "Uses"), tr("المبيعات", "Sales"), tr("الخصم", "Discount"), tr("كل جنيه خصم جاب", "Sales per 1 EGP off")].map((h) => <th key={h} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
                  <tbody>{r.promo.map((x) => <tr key={x.code} className="border-t border-line"><td className="px-4 py-3">{x.code ? <code className="rounded-md bg-soft px-2 py-1 font-mono text-sm font-bold" dir="ltr">{x.code}</code> : <b>{tr("العروض التلقائية", "Automatic offers")}</b>}</td><td className="px-4 py-3">{fmtN(x.uses)}</td><td className="px-4 py-3 font-semibold">{money(x.sales)}</td><td className="px-4 py-3 text-sale">{money(x.discount)}</td><td className="px-4 py-3">{x.discount ? `${(x.sales / x.discount).toFixed(1)}×` : "—"}</td></tr>)}</tbody>
                </table>
              ) : <Empty icon={<TicketIcon className="size-7" />} title={tr("مفيش خصومات اتستخدمت في الفترة دي", "No discounts were used in this period")} />}
            </Card>
          </Section>
          <p className="m-0 text-center text-xs text-muted">{tr(`Alnajaar · ${periodName} · اتعمل ${new Date().toLocaleString("ar-EG")}`, `Alnajaar · ${periodName} · generated ${new Date().toLocaleString("en-GB")}`)}</p>
        </div>
      )}
    </>
  );
}
