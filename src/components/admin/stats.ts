import type { Order } from "@/lib/types";
import { net, counts } from "@/lib/pricing";

export type Period = "today" | "7" | "30" | "365";
/** A fixed date far in the future: "up to now" without reading the clock during render. */
export const FOREVER = new Date(8.64e15);
export const DAYS: Record<Period, number> = { today: 1, "7": 7, "30": 30, "365": 365 };

type Item = { name_ar: string; name_en: string; qty: number; line_total: number };
export type OrderWithItems = Order & { order_items?: Item[] };

/** Start of the current and previous windows for a period. */
export function windows(p: Period, now = new Date()) {
  const start = new Date(now);
  if (p === "today") start.setHours(0, 0, 0, 0);
  else start.setDate(start.getDate() - DAYS[p]);
  const prevStart = new Date(start);
  if (p === "today") prevStart.setDate(prevStart.getDate() - 1);
  else prevStart.setDate(prevStart.getDate() - DAYS[p]);
  return { start, prevStart };
}

export function kpis(orders: OrderWithItems[], from: Date, to: Date) {
  const inRange = orders.filter((o) => { const d = new Date(o.created_at); return d >= from && d < to; });
  const live = inRange.filter((o) => counts(o));
  const sales = live.reduce((a, o) => a + net(o), 0);
  const phones = new Set(inRange.map((o) => o.phone));
  const earlier = new Set(orders.filter((o) => new Date(o.created_at) < from).map((o) => o.phone));
  const fresh = [...phones].filter((p) => !earlier.has(p)).length;
  const finished = inRange.filter((o) => o.status === "delivered" || o.status === "cancelled");
  return {
    sales,
    count: inRange.length,
    aov: live.length ? sales / live.length : 0,
    newCustomers: fresh,
    delivered: finished.length ? inRange.filter((o) => o.status === "delivered").length / finished.length : 0,
    cancelled: inRange.length ? inRange.filter((o) => o.status === "cancelled").length / inRange.length : 0,
    list: inRange,
  };
}

export const change = (now: number, before: number) => (before ? (now - before) / before : now ? 1 : 0);

export function topProducts(list: OrderWithItems[], n = 5) {
  const m = new Map<string, { name_ar: string; name_en: string; qty: number; total: number }>();
  for (const o of list) {
    if (!counts(o)) continue;
    for (const i of o.order_items ?? []) {
      const r = m.get(i.name_en) ?? { name_ar: i.name_ar, name_en: i.name_en, qty: 0, total: 0 };
      r.qty += i.qty - (i.returned_qty ?? 0);
      r.total += Number(i.line_total);
      m.set(i.name_en, r);
    }
  }
  return [...m.values()].sort((a, b) => b.qty - a.qty).slice(0, n);
}

/** Sales grouped into buckets for the bar chart (hours for today, days otherwise, months for a year). */
export function series(list: OrderWithItems[], p: Period, lang: "ar" | "en") {
  const now = new Date();
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", o);
  const buckets: { label: string; from: Date; to: Date; value: number }[] = [];
  if (p === "today") {
    for (let h = 0; h < 24; h += 3) { const f = new Date(now); f.setHours(h, 0, 0, 0); const t = new Date(f); t.setHours(h + 3); buckets.push({ label: fmt({ hour: "numeric" }).format(f), from: f, to: t, value: 0 }); }
  } else if (p === "365") {
    for (let m = 11; m >= 0; m--) { const f = new Date(now.getFullYear(), now.getMonth() - m, 1); const t = new Date(f.getFullYear(), f.getMonth() + 1, 1); buckets.push({ label: fmt({ month: "short" }).format(f), from: f, to: t, value: 0 }); }
  } else {
    const n = DAYS[p];
    for (let d = n - 1; d >= 0; d--) { const f = new Date(now); f.setHours(0, 0, 0, 0); f.setDate(f.getDate() - d); const t = new Date(f); t.setDate(t.getDate() + 1); buckets.push({ label: n <= 7 ? fmt({ weekday: "short" }).format(f) : fmt({ day: "numeric" }).format(f), from: f, to: t, value: 0 }); }
  }
  for (const o of list) {
    if (!counts(o)) continue;
    const d = new Date(o.created_at);
    const b = buckets.find((x) => d >= x.from && d < x.to);
    if (b) b.value += net(o);
  }
  return buckets;
}
