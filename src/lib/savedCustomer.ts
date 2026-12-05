/** Checkout details kept on this device only, so a returning customer doesn't type them again. */
export type SavedCustomer = { name: string; phone: string; zoneId: string; area: string; address: string };
const KEY = "an_customer";

export function loadCustomer(): SavedCustomer | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); return v && typeof v === "object" && typeof v.phone === "string" ? v : null; } catch { return null; }
}
export function saveCustomer(c: SavedCustomer) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode: nothing to keep */ }
}
export function forgetCustomer() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
