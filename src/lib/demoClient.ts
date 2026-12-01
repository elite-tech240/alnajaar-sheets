/**
 * In-memory stand-in for the Supabase client, used only when NEXT_PUBLIC_DEMO_DATA=1.
 * It supports the small query surface this app uses so the store and admin can be previewed offline.
 */
import { DEMO_CATEGORIES, DEMO_PRODUCTS } from "./demo";

type Row = Record<string, unknown>;
type Res = { data: unknown; error: { message: string; code?: string } | null; count?: number | null };

const db: Record<string, Row[]> = {};
const rid = () => Math.random().toString(36).slice(2, 12);

function seed() {
  if (db.products) return;
  db.categories = DEMO_CATEGORIES.map((c) => ({ ...c }));
  db.products = DEMO_PRODUCTS.map((p) => { const row: Row = { ...p }; delete row.variants; delete row.categories; return row; });
  db.variants = DEMO_PRODUCTS.flatMap((p) => (p.variants ?? []).map((v) => ({ ...v })));
  db.shipping_zones = [
    { id: "z1", name_ar: "القاهرة", name_en: "Cairo", fee: 60, free_over: 1500, sort: 1, is_active: true },
    { id: "z2", name_ar: "الجيزة", name_en: "Giza", fee: 60, free_over: 1500, sort: 2, is_active: true },
    { id: "z3", name_ar: "الإسكندرية", name_en: "Alexandria", fee: 80, free_over: 2000, sort: 3, is_active: true },
    { id: "z4", name_ar: "الدقهلية", name_en: "Dakahlia", fee: 90, free_over: null, sort: 4, is_active: true },
  ];
  const names = ["منى أحمد", "أحمد سمير", "سارة علي", "محمد حسن", "ريم خالد", "كريم فؤاد", "نهى عادل", "يوسف إبراهيم"];
  const govs = ["القاهرة", "الجيزة", "الإسكندرية", "الدقهلية"];
  const statuses = ["new", "new", "packed", "shipped", "delivered", "delivered", "delivered", "cancelled"];
  db.orders = [];
  db.order_items = [];
  const srcs = ["website", "facebook", "instagram", "website", "whatsapp", "tiktok", "phone", "website"];
  for (let i = 0; i < 64; i++) {
    const created = new Date(Date.now() - i * 19 * 3600_000).toISOString();
    const p = DEMO_PRODUCTS[i % DEMO_PRODUCTS.length];
    const v = p.variants![i % p.variants!.length];
    const qty = 1 + (i % 3);
    const sub = Number(v.price ?? p.price) * qty;
    const ship = sub >= 1500 ? 0 : 60;
    const id = rid();
    db.orders.push({ id, order_number: 1086 - i, source: srcs[i % srcs.length], customer_name: names[i % names.length], phone: `010${String(12345670 + (i % 8)).padStart(8, "0")}`, email: null, governorate: govs[i % govs.length], zone_id: `z${(i % 4) + 1}`, lang: "ar", payment_method: i % 6 === 1 ? "instapay" : "cod", area: "مدينة نصر", address: "شارع عباس العقاد، عمارة 12، الدور 3", notes: i % 5 === 0 ? "الاتصال قبل الوصول" : null, confirmed_at: i % 3 ? created : null, status: statuses[i % statuses.length], payment_status: statuses[i % statuses.length] === "delivered" ? "paid" : "pending", gift_wrap: i % 4 === 0, subtotal: sub, shipping: ship, discount: 0, total: sub + ship, coupon_code: null, cancel_reason: statuses[i % statuses.length] === "cancelled" ? "العميل غيّر رأيه" : null, created_at: created });
    db.order_items.push({ id: rid(), order_id: id, product_id: p.id, variant_id: v.id, name_ar: p.name_ar, name_en: p.name_en, variant_label: `${v.size_ar} · ${v.color_ar}`, unit_price: Number(v.price ?? p.price), qty, line_total: sub });
  }
  db.reviews = [
    { id: rid(), product_id: "p1", name: "منى", city: "القاهرة", rating: 5, body: "الطقم أحلى من الصور، والتطريز متين بعد كذا غسلة.", status: "published", pinned: true, reply: null, created_at: new Date(Date.now() - 86400_000 * 3).toISOString() },
    { id: rid(), product_id: "p2", name: "أحمد", city: "الجيزة", rating: 5, body: "الملاية مقاسها مظبوط على المرتبة والأستك قوي.", status: "published", pinned: false, reply: null, created_at: new Date(Date.now() - 86400_000 * 5).toISOString() },
    { id: rid(), product_id: "p4", name: "سارة", city: "الإسكندرية", rating: 4, body: "البشاكير ناعمة وبتنشّف بسرعة.", status: "published", pinned: false, reply: "شكراً يا سارة!", created_at: new Date(Date.now() - 86400_000 * 8).toISOString() },
    { id: rid(), product_id: "p3", name: "ريم", city: null, rating: 5, body: "الكوفرتة تقيلة ودافية جداً.", status: "pending", pinned: false, reply: null, created_at: new Date(Date.now() - 3600_000 * 5).toISOString() },
    { id: rid(), product_id: "p5", name: "كريم", city: "طنطا", rating: 2, body: "اللون مختلف شوية عن الصورة.", status: "pending", pinned: false, reply: null, created_at: new Date(Date.now() - 3600_000 * 20).toISOString() },
  ];
  db.reviews.push(
    { id: rid(), product_id: "p2", name: "نور حسن", city: null, rating: 5, body: "وصلتني النهارده، القماش ناعم جداً", status: "published", pinned: false, reply: "منوّرة يا نور!", source: "instagram", handle: "nour.home", source_url: null, created_at: new Date(Date.now() - 86400_000).toISOString() },
    { id: rid(), product_id: "p3", name: "مريم", city: null, rating: 5, body: "الكوفرتة دي في الفيديو أحلى بكتير على الطبيعة", status: "published", pinned: false, reply: null, source: "tiktok", handle: "mariam_decor", source_url: null, created_at: new Date(Date.now() - 86400_000 * 2).toISOString() },
    { id: rid(), product_id: null, name: "أحمد سمير", city: "الجيزة", rating: 5, body: "تعامل محترم وتوصيل سريع، أكيد هطلب تاني.", status: "published", pinned: false, reply: null, source: "facebook", handle: null, source_url: null, created_at: new Date(Date.now() - 86400_000 * 4).toISOString() },
    { id: rid(), product_id: "p4", name: "سارة", city: "الإسكندرية", rating: 5, body: "البشاكير وصلت، شكراً جداً على التغليف الحلو", status: "published", pinned: false, reply: "العفو يا سارة، نورتينا", source: "whatsapp", handle: null, source_url: null, created_at: new Date(Date.now() - 86400_000 * 6).toISOString() },
  );
  db.coupons = [
    { id: rid(), code: "WELCOME10", kind: "percent", value: 10, min_total: 0, starts_at: null, ends_at: null, max_uses: null, used: 14, is_active: true, created_at: new Date().toISOString() },
    { id: rid(), code: "FREESHIP", kind: "free_ship", value: 0, min_total: 1000, starts_at: null, ends_at: "2026-12-15", max_uses: 200, used: 31, is_active: false, created_at: new Date().toISOString() },
  ];
  db.customers = [{ phone: "01012345673", name: "محمد حسن", email: null, notes: "بيفضّل التوصيل بعد العصر", block_cod: false, created_at: new Date().toISOString() }];
  db.team_invites = [];
  db.product_costs = DEMO_PRODUCTS.slice(0, 6).map((p) => ({ product_id: p.id, cost: Math.round(Number(p.price) * 0.55) }));
  const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  db.admin_logs = [
    { id: 9, created_at: ago(4), actor: "demo", actor_label: "Nora", action: "update", entity: "orders", entity_id: db.orders[1].id, label: `#${db.orders[1].order_number}`, changes: { status: ["new", "packed"] } },
    { id: 8, created_at: ago(18), actor: null, actor_label: null, action: "insert", entity: "orders", entity_id: db.orders[0].id, label: `#${db.orders[0].order_number}`, changes: null },
    { id: 7, created_at: ago(55), actor: "demo", actor_label: "Nora", action: "update", entity: "products", entity_id: "p1", label: "طقم ملايات قطن مطرّز", changes: { price: [1450, 1290], is_active: [false, true] } },
    { id: 6, created_at: ago(120), actor: "m2", actor_label: "ahmed.orders", action: "update", entity: "orders", entity_id: db.orders[3].id, label: `#${db.orders[3].order_number}`, changes: { confirmed_at: [null, ago(120)] } },
    { id: 5, created_at: ago(300), actor: "demo", actor_label: "Nora", action: "update", entity: "store_settings", entity_id: "store", label: "store", changes: { payments: true, tiktok: true } },
    { id: 4, created_at: ago(1500), actor: "demo", actor_label: "Nora", action: "insert", entity: "coupons", entity_id: "c9", label: "WINTER15", changes: null },
    { id: 3, created_at: ago(1600), actor: "demo", actor_label: "Nora", action: "delete", entity: "shipping_zones", entity_id: "z9", label: "أسوان", changes: null },
    { id: 2, created_at: ago(1700), actor: "demo", actor_label: "Nora", action: "insert", entity: "admins", entity_id: "m2", label: "Ahmed", changes: null },
  ];
  db.store_settings = [];
  db.subscribers = [];
}

const REL: Record<string, Record<string, { table: string; fk: string; many: boolean; local?: string }>> = {
  products: { variants: { table: "variants", fk: "product_id", many: true }, categories: { table: "categories", fk: "id", many: false, local: "category_id" } },
  orders: { order_items: { table: "order_items", fk: "order_id", many: true } },
  reviews: { products: { table: "products", fk: "id", many: false, local: "product_id" } },
  variants: { products: { table: "products", fk: "id", many: false, local: "product_id" } },
};

function embed(table: string, rows: Row[], select: string): Row[] {
  const rels = [...select.matchAll(/(\w+)\(([^()]*)\)/g)].map((m) => m[1]);
  return rows.map((r) => {
    const out: Row = { ...r };
    for (const name of rels) {
      const rel = REL[table]?.[name];
      if (!rel) continue;
      const list = db[rel.table] ?? [];
      out[name] = rel.many ? list.filter((x) => x[rel.fk] === r.id).map((x) => ({ ...x })) : (list.find((x) => x[rel.fk] === r[rel.local!]) ?? null);
    }
    return out;
  });
}

class Query implements PromiseLike<Res> {
  private filters: ((r: Row) => boolean)[] = [];
  private sorts: [string, boolean][] = [];
  private lim: number | null = null;
  private mode: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private sel = "*";
  private singleMode: "one" | "maybe" | null = null;
  private countOpt = false;
  private head = false;
  private returning = false;
  constructor(private table: string) { seed(); db[table] ??= []; }

  select(cols = "*", opts?: { count?: string; head?: boolean }) { this.sel = cols; if (this.mode !== "select") this.returning = true; this.countOpt = !!opts?.count; this.head = !!opts?.head; return this; }
  insert(rows: Row | Row[]) { this.mode = "insert"; this.payload = rows; return this; }
  update(patch: Row) { this.mode = "update"; this.payload = patch; return this; }
  upsert(rows: Row | Row[]) { this.mode = "upsert"; this.payload = rows; return this; }
  delete() { this.mode = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  in(c: string, v: unknown[]) { this.filters.push((r) => v.includes(r[c])); return this; }
  lte(c: string, v: number | string) { this.filters.push((r) => (r[c] as number) <= (v as number)); return this; }
  gte(c: string, v: number | string) { this.filters.push((r) => (r[c] as number) >= (v as number)); return this; }
  lt(c: string, v: number | string) { this.filters.push((r) => (r[c] as number) < (v as number)); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.sorts.push([c, o?.ascending !== false]); return this; }
  limit(n: number) { this.lim = n; return this; }
  private off = 0;
  range(a: number, b: number) { this.off = a; this.lim = b - a + 1; return this; }
  or(expr: string) {
    const parts = expr.split(",").map((x) => x.match(/^(\w+)\.ilike\.%(.*)%$/)).filter(Boolean) as RegExpMatchArray[];
    this.filters.push((r) => parts.some(([, c, v]) => String(r[c] ?? "").toLowerCase().includes(v.toLowerCase())));
    return this;
  }
  maybeSingle() { this.singleMode = "maybe"; return this; }
  single() { this.singleMode = "one"; return this; }

  private run(): Res {
    const t = db[this.table];
    const key = this.table === "store_settings" ? "key" : this.table === "customers" || this.table === "subscribers" ? "phone" : "id";
    let rows: Row[];
    if (this.mode === "insert" || this.mode === "upsert") {
      const list: Row[] = (Array.isArray(this.payload) ? this.payload : [this.payload!]).map((r) => ({ ...(key === "id" ? { id: rid() } : {}), created_at: new Date().toISOString(), ...r }));
      for (const r of list) {
        const i = t.findIndex((x) => x[key] === r[key]);
        if (i >= 0) {
          if (this.mode === "insert") return { data: null, error: { message: "duplicate key value", code: "23505" } };
          t[i] = { ...t[i], ...r };
        } else t.push(r);
      }
      rows = list.map((r) => t.find((x) => x[key] === r[key])!);
    } else {
      rows = t.filter((r) => this.filters.every((f) => f(r)));
      if (this.mode === "update") rows.forEach((r) => Object.assign(r, this.payload));
      if (this.mode === "delete") { db[this.table] = t.filter((r) => !rows.includes(r)); }
    }
    for (const [c, asc] of [...this.sorts].reverse()) rows = [...rows].sort((a, b) => ((a[c] as number) > (b[c] as number) ? 1 : (a[c] as number) < (b[c] as number) ? -1 : 0) * (asc ? 1 : -1));
    const count = rows.length;
    if (this.lim !== null) rows = rows.slice(this.off, this.off + this.lim);
    if (this.mode !== "select" && !this.returning) return { data: null, error: null, count };
    let data: unknown = this.head ? null : embed(this.table, rows, this.sel);
    if (this.singleMode) data = (data as Row[])[0] ?? null;
    if (this.singleMode === "one" && !data) return { data: null, error: { message: "no rows", code: "PGRST116" } };
    return { data, error: null, count: this.countOpt ? count : null };
  }

  then<A = Res, B = never>(ok?: ((v: Res) => A | PromiseLike<A>) | null, err?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return new Promise<Res>((r) => setTimeout(() => r(this.run()), 120)).then(ok, err);
  }
}


function placeOrder(c: Row, items: { variant_id: string; qty: number }[], coupon?: string | null): Res {
  seed();
  const zone = db.shipping_zones.find((z) => z.id === c.zone_id);
  let sub = 0;
  const lines: Row[] = [];
  for (const it of items) {
    const v = db.variants.find((x) => x.id === it.variant_id);
    const p = v && db.products.find((x) => x.id === v.product_id);
    if (!v || !p) return { data: null, error: { message: "product_unavailable" } };
    if ((v.stock as number) < it.qty) return { data: null, error: { message: "out_of_stock" } };
    v.stock = (v.stock as number) - it.qty;
    const price = Number(v.price ?? p.price);
    sub += price * it.qty;
    lines.push({ id: rid(), variant_id: v.id, name_ar: p.name_ar, name_en: p.name_en, variant_label: `${v.size_ar} · ${v.color_ar}`, unit_price: price, qty: it.qty, line_total: price * it.qty });
  }
  const ship = zone ? (zone.free_over !== null && sub >= (zone.free_over as number) ? 0 : (zone.fee as number)) : 0;
  const cr = coupon ? (rpcs.check_coupon({ p_code: coupon, p_subtotal: sub }).data as Row) : null;
  const disc = cr?.ok ? (cr.discount as number) : 0;
  const shipping = cr?.ok && cr.kind === "free_ship" ? 0 : ship;
  const num = Math.max(1000, ...db.orders.map((o) => o.order_number as number)) + 1;
  const id = rid();
  db.orders.unshift({ id, order_number: num, customer_name: c.name, phone: c.phone, email: null, governorate: zone?.name_ar ?? "", area: c.area, address: c.address, notes: c.notes || null, payment_method: "cod", status: "new", payment_status: "pending", gift_wrap: !!c.gift_wrap, subtotal: sub, shipping, discount: disc, total: sub - disc + shipping, coupon_code: cr?.ok ? cr.code : null, cancel_reason: null, source: c.source ?? "website", created_at: new Date().toISOString() });
  lines.forEach((l) => db.order_items.push({ ...l, order_id: id }));
  return { data: { order_number: num }, error: null };
}

const team: Row[] = [{ user_id: "demo", role: "owner", username: null, name: "Nora", email: "owner@alnajaar.com", created_at: new Date(Date.now() - 86400_000 * 9).toISOString(), last_sign_in_at: new Date().toISOString() }];

const rpcs: Record<string, (a: Row) => Res> = {
  is_admin: () => ({ data: true, error: null }),
  my_role: () => ({ data: "owner", error: null }),
  team_members: () => ({ data: team, error: null }),
  admin_create_member: (a) => {
    if (team.some((m) => m.username === a.p_username)) return { data: null, error: { message: "username_taken" } };
    team.push({ user_id: rid(), role: a.p_role, username: a.p_username, name: a.p_name, email: `${a.p_username}@team.alnajaar.app`, created_at: new Date().toISOString(), last_sign_in_at: null });
    return { data: "ok", error: null };
  },
  admin_update_member: (a) => { const m = team.find((x) => x.user_id === a.p_user); if (m) { m.role = m.role === "owner" ? "owner" : a.p_role; m.name = a.p_name; } return { data: null, error: null }; },
  admin_delete_member: (a) => { const i = team.findIndex((x) => x.user_id === a.p_user); if (i > 0) team.splice(i, 1); return { data: null, error: null }; },
  admin_update_order: (a) => {
    seed();
    const o = db.orders.find((x) => x.id === a.p_order);
    if (!o) return { data: null, error: { message: "not_found" } };
    const c = a.p_customer as Row;
    db.order_items.filter((i) => i.order_id === o.id).forEach((i) => { const v = db.variants.find((x) => x.id === i.variant_id); if (v) v.stock = (v.stock as number) + (i.qty as number); });
    db.order_items = db.order_items.filter((i) => i.order_id !== o.id);
    let sub = 0;
    for (const it of a.p_items as { variant_id: string; qty: number }[]) {
      const v = db.variants.find((x) => x.id === it.variant_id); const p = v && db.products.find((x) => x.id === v.product_id);
      if (!v || !p) return { data: null, error: { message: "product_unavailable" } };
      if ((v.stock as number) < it.qty) return { data: null, error: { message: "out_of_stock" } };
      v.stock = (v.stock as number) - it.qty;
      const price = Number(v.price ?? p.price); sub += price * it.qty;
      db.order_items.push({ id: rid(), order_id: o.id, product_id: p.id, variant_id: v.id, name_ar: p.name_ar, name_en: p.name_en, variant_label: `${v.size_en} · ${v.color_en}`, unit_price: price, qty: it.qty, line_total: price * it.qty });
    }
    const z = db.shipping_zones.find((x) => x.id === c.zone_id);
    const ship = z ? (z.free_over !== null && sub >= (z.free_over as number) ? 0 : (z.fee as number)) : 0;
    Object.assign(o, { customer_name: c.name, phone: c.phone, zone_id: c.zone_id, governorate: z?.name_ar ?? o.governorate, area: c.area, address: c.address, notes: c.notes || null, subtotal: sub, shipping: ship, total: sub - (o.discount as number) + ship, edited_at: new Date().toISOString(), confirmed_at: null });
    return { data: { order_number: o.order_number }, error: null };
  },
  check_coupon: (a) => {
    seed();
    const c = db.coupons.find((x) => x.code === String(a.p_code).trim().toUpperCase());
    const sub = Number(a.p_subtotal);
    if (!c || !c.is_active) return { data: { ok: false, reason: "invalid" }, error: null };
    if (sub < (c.min_total as number)) return { data: { ok: false, reason: "min_total", min_total: c.min_total }, error: null };
    const discount = c.kind === "percent" ? Math.round((sub * (c.value as number)) / 100) : c.kind === "fixed" ? Math.min(c.value as number, sub) : 0;
    return { data: { ok: true, code: c.code, kind: c.kind, value: c.value, discount }, error: null };
  },
  place_order: (a) => placeOrder(a.p_customer as Row, a.p_items as { variant_id: string; qty: number }[]),
  place_order_v2: (a) => placeOrder(a.p_customer as Row, a.p_items as { variant_id: string; qty: number }[], a.p_coupon as string | null),
  track_order: (a) => {
    seed();
    const o = db.orders.find((x) => x.order_number === Number(a.p_number) && x.phone === a.p_phone);
    return { data: o ? { ...o, items: db.order_items.filter((i) => i.order_id === o.id) } : null, error: null };
  },
};

const session = { user: { id: "demo", email: "owner@alnajaar.com", phone: "" }, access_token: "demo" };

export function demoClient() {
  return {
    from: (t: string) => new Query(t),
    rpc: (name: string, args: Row = {}) => new Promise<Res>((r) => setTimeout(() => r(rpcs[name]?.(args) ?? { data: null, error: { message: `function ${name} not found`, code: "PGRST202" } }), 150)),
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async () => ({ data: { session }, error: null }),
      signOut: async () => ({ error: null }),
      signInWithOtp: async () => ({ data: null, error: { message: "sms provider not configured" } }),
      verifyOtp: async () => ({ data: null, error: { message: "invalid" } }),
    },
    storage: {
      from: () => ({
        upload: async (path: string) => ({ data: { path }, error: null }),
        remove: async () => ({ data: null, error: null }),
      }),
    },
  };
}
