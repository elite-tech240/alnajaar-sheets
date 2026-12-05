import type { Order, OrderStatus } from "@/lib/types";
import type { OrderSource } from "./OrderSource";
import { net, counts } from "@/lib/pricing";

export type RItem = { product_id: string | null; variant_id: string | null; name_ar: string; name_en: string; variant_label: string | null; qty: number; line_total: number; returned_qty?: number };
export type ROrder = Order & { order_items?: RItem[]; confirmed_at?: string | null; source?: OrderSource };
export type RVariant = { id: string; stock: number; size_ar: string; size_en: string; color_ar: string; color_en: string; product_id: string; products: { name_ar: string; name_en: string; is_active: boolean } | null };
export type RProduct = { id: string; name_ar: string; name_en: string; is_active: boolean; created_at: string };
export type RLog = { entity_id: string | null; created_at: string; changes: { status?: [OrderStatus, OrderStatus] } | null };

const DAY = 86_400_000;
const live = (o: ROrder) => counts(o);
const inRange = (iso: string, from: Date, to: Date) => { const t = new Date(iso).getTime(); return t >= from.getTime() && t < to.getTime(); };

/** Money and count totals for a window; profit only counts items whose product has a cost. */
export function summary(orders: ROrder[], from: Date, to: Date, costs: Map<string, number>) {
  const list = orders.filter((o) => inRange(o.created_at, from, to));
  const ok = list.filter(live);
  const sales = ok.reduce((a, o) => a + net(o), 0);
  let profit = 0, costed = 0, uncosted = 0;
  for (const o of ok) {
    let orderProfit = -Number(o.discount ?? 0);
    for (const i of o.order_items ?? []) {
      const c = i.product_id ? costs.get(i.product_id) : undefined;
      if (c === undefined) { uncosted += i.qty; continue; }
      costed += i.qty;
      orderProfit += Number(i.line_total) - c * i.qty;
    }
    profit += orderProfit;
  }
  return { list, ok, sales, orders: list.length, aov: ok.length ? sales / ok.length : 0, profit, costed, uncosted, discounts: ok.reduce((a, o) => a + Number(o.discount ?? 0), 0), shipping: ok.reduce((a, o) => a + Number(o.shipping), 0) };
}

/** Values per day (or per hour for one day) for sparklines. */
export function daily(orders: ROrder[], from: Date, to: Date, pick: (os: ROrder[]) => number) {
  const span = to.getTime() - from.getTime();
  const step = span <= DAY * 1.01 ? DAY / 24 : span > DAY * 120 ? DAY * 7 : DAY;
  const out: number[] = [];
  for (let t = from.getTime(); t < to.getTime(); t += step) {
    const a = new Date(t), b = new Date(Math.min(t + step, to.getTime()));
    out.push(pick(orders.filter((o) => inRange(o.created_at, a, b))));
  }
  return out;
}

export function bySource(ok: ROrder[]) {
  const m = new Map<OrderSource, { n: number; sales: number }>();
  for (const o of ok) { const k = o.source ?? "website"; const r = m.get(k) ?? { n: 0, sales: 0 }; r.n++; r.sales += net(o); m.set(k, r); }
  return [...m.entries()].map(([k, v]) => ({ k, ...v, aov: v.n ? v.sales / v.n : 0 })).sort((a, b) => b.sales - a.sales);
}

export function byGov(ok: ROrder[]) {
  const m = new Map<string, { n: number; sales: number; ship: number }>();
  for (const o of ok) { const r = m.get(o.governorate) ?? { n: 0, sales: 0, ship: 0 }; r.n++; r.sales += net(o); r.ship += Number(o.shipping); m.set(o.governorate, r); }
  return [...m.entries()].map(([g, v]) => ({ g, ...v })).sort((a, b) => b.n - a.n);
}

/** 7×24 grid of order counts: [weekday][hour] (Saturday first, the Egyptian week). */
export function heat(list: ROrder[]) {
  const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const o of list) { const d = new Date(o.created_at); g[(d.getDay() + 1) % 7][d.getHours()]++; }
  return g;
}

export function productStats(ok: ROrder[]) {
  const m = new Map<string, { id: string; name_ar: string; name_en: string; qty: number; sales: number }>();
  const sizes = new Map<string, number>(), colors = new Map<string, number>();
  for (const o of ok) for (const i of o.order_items ?? []) {
    const k = i.product_id ?? i.name_en;
    const r = m.get(k) ?? { id: k, name_ar: i.name_ar, name_en: i.name_en, qty: 0, sales: 0 };
    r.qty += i.qty - (i.returned_qty ?? 0); r.sales += Number(i.line_total); m.set(k, r);
    const [size, color] = (i.variant_label ?? "").split(" · ");
    if (size) sizes.set(size, (sizes.get(size) ?? 0) + i.qty);
    if (color) colors.set(color, (colors.get(color) ?? 0) + i.qty);
  }
  const all = [...m.values()];
  const sort = (x: Map<string, number>) => [...x.entries()].sort((a, b) => b[1] - a[1]);
  return { all, sizes: sort(sizes), colors: sort(colors) };
}

/** Low-stock variants with a sell-out estimate from the last 30 days' pace. */
export function runout(variants: RVariant[], orders: ROrder[], now: Date) {
  const since = new Date(now.getTime() - 30 * DAY);
  const sold = new Map<string, number>();
  for (const o of orders) if (live(o) && new Date(o.created_at) >= since) for (const i of o.order_items ?? []) if (i.variant_id) sold.set(i.variant_id, (sold.get(i.variant_id) ?? 0) + i.qty);
  return variants
    .filter((v) => v.products?.is_active !== false)
    .map((v) => { const pace = (sold.get(v.id) ?? 0) / 30; return { ...v, pace, days: pace > 0 ? Math.floor(v.stock / pace) : null }; })
    .filter((v) => v.stock === 0 || (v.days !== null && v.days <= 21) || v.stock <= 3)
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999) || a.stock - b.stock)
    .slice(0, 12);
}

export function stale(products: RProduct[], orders: ROrder[], now: Date, days = 30) {
  const since = new Date(now.getTime() - days * DAY);
  const recent = new Set<string>();
  for (const o of orders) if (live(o) && new Date(o.created_at) >= since) for (const i of o.order_items ?? []) if (i.product_id) recent.add(i.product_id);
  return products.filter((p) => p.is_active && !recent.has(p.id) && new Date(p.created_at) < since);
}

export function ops(list: ROrder[], logs: RLog[]) {
  const count = (s: OrderStatus) => list.filter((o) => o.status === s).length;
  const reached = { new: list.length, packed: list.filter((o) => ["packed", "shipped", "delivered"].includes(o.status)).length, shipped: list.filter((o) => ["shipped", "delivered"].includes(o.status)).length, delivered: count("delivered") };
  const reasons = new Map<string, number>();
  list.filter((o) => o.status === "cancelled").forEach((o) => { const r = o.cancel_reason?.trim() || "—"; reasons.set(r, (reasons.get(r) ?? 0) + 1); });
  // timings from the activity log (only exists for changes made since the log started)
  const byOrder = new Map(list.map((o) => [o.id, o]));
  const shipAt = new Map<string, number>(), delAt = new Map<string, number>();
  for (const l of logs) {
    const to = l.changes?.status?.[1];
    if (!l.entity_id || !byOrder.has(l.entity_id)) continue;
    if (to === "shipped") shipAt.set(l.entity_id, new Date(l.created_at).getTime());
    if (to === "delivered") delAt.set(l.entity_id, new Date(l.created_at).getTime());
  }
  const toShip: number[] = [], toDeliver: number[] = [];
  shipAt.forEach((t, id) => toShip.push(t - new Date(byOrder.get(id)!.created_at).getTime()));
  delAt.forEach((t, id) => { const s = shipAt.get(id); if (s) toDeliver.push(t - s); });
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const conf = list.filter((o) => o.confirmed_at), unconf = list.filter((o) => !o.confirmed_at);
  const cancelRate = (a: ROrder[]) => (a.length ? a.filter((o) => o.status === "cancelled").length / a.length : 0);
  return {
    reached, cancelled: count("cancelled"), cancelRate: cancelRate(list),
    reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]),
    toShip: avg(toShip), toDeliver: avg(toDeliver), timedN: toShip.length,
    confirmedShare: list.length ? conf.length / list.length : 0, cancelConfirmed: cancelRate(conf), cancelUnconfirmed: cancelRate(unconf), confN: conf.length, unconfN: unconf.length,
  };
}

export function customers(all: ROrder[], from: Date, to: Date, now: Date) {
  const per = new Map<string, { phone: string; name: string; gov: string; n: number; spent: number; first: number; last: number }>();
  for (const o of all) {
    const t = new Date(o.created_at).getTime();
    const r = per.get(o.phone) ?? { phone: o.phone, name: o.customer_name, gov: o.governorate, n: 0, spent: 0, first: t, last: t };
    if (live(o)) { r.n++; r.spent += net(o); }
    r.first = Math.min(r.first, t); r.last = Math.max(r.last, t);
    per.set(o.phone, r);
  }
  const inWin = all.filter((o) => inRange(o.created_at, from, to));
  const buyers = new Set(inWin.map((o) => o.phone));
  let fresh = 0, back = 0;
  buyers.forEach((p) => { const r = per.get(p)!; if (r.first >= from.getTime()) fresh++; else back++; });
  const list = [...per.values()];
  return {
    fresh, back,
    repeatRate: list.length ? list.filter((r) => r.n > 1).length / list.length : 0,
    top: [...list].sort((a, b) => b.spent - a.spent).slice(0, 10),
    dormant: list.filter((r) => r.n > 0 && now.getTime() - r.last > 90 * DAY).sort((a, b) => b.spent - a.spent).slice(0, 10),
  };
}

export function promos(ok: ROrder[]) {
  const m = new Map<string, { code: string; uses: number; sales: number; discount: number }>();
  for (const o of ok) {
    if (!Number(o.discount)) continue;
    const k = o.coupon_code ?? "";
    const r = m.get(k) ?? { code: k, uses: 0, sales: 0, discount: 0 };
    r.uses++; r.sales += net(o); r.discount += Number(o.discount); m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.sales - a.sales);
}

export const change = (now: number, before: number) => (before ? (now - before) / Math.abs(before) : now ? 1 : 0);

/** Returns in a window: how many orders had items come back, money refunded, rate against delivered orders, reasons and most-returned products. */
export function returns(list: ROrder[]) {
  const hit = list.filter((o) => o.status === "returned" || (o.order_items ?? []).some((i) => (i.returned_qty ?? 0) > 0));
  const delivered = list.filter((o) => o.status === "delivered" || o.status === "returned").length;
  const reasons = new Map<string, number>();
  hit.forEach((o) => { const r = o.return_reason?.trim() || "—"; reasons.set(r, (reasons.get(r) ?? 0) + 1); });
  const prod = new Map<string, { name_ar: string; name_en: string; qty: number }>();
  let pieces = 0;
  for (const o of hit) for (const i of o.order_items ?? []) {
    const q = i.returned_qty ?? 0; if (!q) continue;
    pieces += q;
    const k = i.product_id ?? i.name_en; const r = prod.get(k) ?? { name_ar: i.name_ar, name_en: i.name_en, qty: 0 }; r.qty += q; prod.set(k, r);
  }
  return {
    n: hit.length, full: hit.filter((o) => o.status === "returned").length, pieces,
    refunded: hit.reduce((a, o) => a + Number(o.refund_amount ?? 0), 0),
    rate: delivered ? hit.length / delivered : 0,
    reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]),
    products: [...prod.values()].sort((a, b) => b.qty - a.qty).slice(0, 5),
  };
}
