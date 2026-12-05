import { activeRules, type AutoOffers, type OfferRule } from "./settings";
import type { Zone } from "./types";

export type CouponResult = { ok: true; code: string; kind: "percent" | "fixed" | "free_ship"; value: number; discount: number } | { ok: false; reason: string; min_total?: number };

/** Order totals shown to the customer. The database works them out again when the order is placed. */
export function totals(opts: { subtotal: number; count: number; offers: AutoOffers; coupon: CouponResult | null; zone?: Zone | null }) {
  const { subtotal, count, offers, coupon, zone } = opts;
  let best = 0;
  let rule: OfferRule | null = null;
  let freeByRule = false;
  for (const r of activeRules(offers)) {
    if (r.kind === "free_ship") { if (subtotal >= r.min) freeByRule = true; continue; }
    const applies = r.kind === "sitewide" || (r.kind === "qty" && count >= r.min) || (r.kind === "amount" && subtotal >= r.min);
    const off = applies ? Math.round((subtotal * Math.min(r.percent, 90)) / 100) : 0;
    if (off > best) { best = off; rule = r; }
  }
  const couponOff = coupon?.ok ? (coupon.kind === "percent" ? Math.round((subtotal * Math.min(coupon.value, 100)) / 100) : coupon.kind === "fixed" ? Math.min(coupon.value, subtotal) : 0) : 0;
  // the bigger of the automatic discount and the coupon applies, not both
  const discount = Math.max(best, couponOff);
  const discountRule = discount > 0 && best > couponOff ? rule : null;
  const freeByZone = !!zone && zone.free_over !== null && subtotal >= Number(zone.free_over);
  const freeByCoupon = coupon?.ok && coupon.kind === "free_ship";
  const free = freeByRule || freeByZone || !!freeByCoupon;
  const shipping = zone ? (free ? 0 : Number(zone.fee)) : null;
  return { discount, discountRule, couponOff, freeByRule, shipping, total: subtotal - discount + (shipping ?? 0) };
}

/** The free-delivery threshold to show (smallest active rule), or null. */
export function freeShipOver(offers: AutoOffers) {
  const v = activeRules(offers).filter((r) => r.kind === "free_ship").map((r) => r.min);
  return v.length ? Math.min(...v) : null;
}

/** The quantity rule shown on listing pages, if any. */
export function qtyRule(offers: AutoOffers) {
  return activeRules(offers).filter((r) => r.kind === "qty").sort((a, b) => b.percent - a.percent)[0] ?? null;
}

/** What the store kept from an order: its total minus anything refunded on a return. */
export const net = (o: { total: number | string; refund_amount?: number | string | null }) => Number(o.total) - Number(o.refund_amount ?? 0);
/** Orders that count as sales: not cancelled and not fully returned. */
export const counts = (o: { status: string }) => o.status !== "cancelled" && o.status !== "returned";
