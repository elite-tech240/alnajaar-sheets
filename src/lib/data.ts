import "server-only";
import { publicClient } from "./supabase";
import type { Category, Product, Review, Zone } from "./types";
import { withDefaults, type SettingsKey } from "./settings";
import { DEMO_CATEGORIES, DEMO_PRODUCTS } from "./demo";

const PRODUCT_FIELDS = "*, variants(*), categories(slug,name_ar,name_en)";
const DEMO = process.env.DEMO_DATA === "1";
const DEMO_REVIEWS = [
  { id: "dr1", product_id: "p1", name: "منى", city: "القاهرة", rating: 5, body: "الطقم أحلى من الصور، والتطريز متين بعد كذا غسلة.", status: "published", pinned: true, reply: null, source: "site", handle: null, created_at: new Date(Date.now() - 86400_000 * 3).toISOString() },
  { id: "dr2", product_id: "p2", name: "نور حسن", city: null, rating: 5, body: "وصلتني النهارده، القماش ناعم جداً 😍", status: "published", pinned: false, reply: "منوّرة يا نور!", source: "instagram", handle: "nour.home", created_at: new Date(Date.now() - 86400_000 * 1).toISOString() },
  { id: "dr3", product_id: "p3", name: "مريم", city: null, rating: 5, body: "الكوفرتة دي في الفيديو أحلى بكتير على الطبيعة", status: "published", pinned: false, reply: null, source: "tiktok", handle: "mariam_decor", created_at: new Date(Date.now() - 86400_000 * 2).toISOString() },
  { id: "dr4", product_id: null, name: "أحمد سمير", city: "الجيزة", rating: 5, body: "تعامل محترم وتوصيل سريع، أكيد هطلب تاني.", status: "published", pinned: false, reply: null, source: "facebook", handle: null, created_at: new Date(Date.now() - 86400_000 * 4).toISOString() },
  { id: "dr5", product_id: "p4", name: "سارة", city: "الإسكندرية", rating: 5, body: "البشاكير وصلت، شكراً جداً على التغليف الحلو", status: "published", pinned: false, reply: "العفو يا سارة، نورتينا", source: "whatsapp", handle: null, created_at: new Date(Date.now() - 86400_000 * 6).toISOString() },
];

/** Run a query; on failure (no network, missing table) log it and return the fallback so the page still renders. */
async function safe<T>(label: string, run: () => PromiseLike<{ data: T | null; error: unknown }>, fallback: T): Promise<T> {
  if (DEMO) return fallback;
  try {
    const { data, error } = await run();
    if (error) throw error;
    return (data ?? fallback) as T;
  } catch (e) {
    console.error(`[data] ${label}:`, (e as { message?: string })?.message ?? e);
    return fallback;
  }
}

const sortVariants = (p: Product) => {
  p.variants?.sort((a, b) => a.sort - b.sort);
  return p;
};

export async function getCategories(): Promise<Category[]> {
  return safe("categories", () => publicClient().from("categories").select("*").eq("is_active", true).order("sort"), DEMO ? DEMO_CATEGORIES : []);
}

export async function getProducts(categoryIds?: string[]): Promise<Product[]> {
  if (DEMO) return DEMO_PRODUCTS.filter((p) => !categoryIds || categoryIds.includes(p.category_id ?? "")).map(sortVariants);
  const rows = await safe<Product[]>(
    "products",
    () => {
      let q = publicClient().from("products").select(PRODUCT_FIELDS).eq("is_active", true);
      if (categoryIds?.length) q = q.in("category_id", categoryIds);
      return q.order("is_featured", { ascending: false }).order("created_at", { ascending: false });
    },
    [],
  );
  return rows.map(sortVariants);
}

export async function getProduct(slug: string): Promise<Product | null> {
  if (DEMO) return DEMO_PRODUCTS.find((p) => p.slug === slug) ?? null;
  const row = await safe<Product | null>("product", () => publicClient().from("products").select(PRODUCT_FIELDS).eq("slug", slug).eq("is_active", true).maybeSingle(), null);
  return row ? sortVariants(row) : null;
}

export async function getZones(): Promise<Zone[]> {
  const demo: Zone[] = [
    { id: "z1", name_ar: "القاهرة", name_en: "Cairo", fee: 60, free_over: 1500, sort: 1, is_active: true },
    { id: "z2", name_ar: "الجيزة", name_en: "Giza", fee: 60, free_over: 1500, sort: 2, is_active: true },
    { id: "z3", name_ar: "الإسكندرية", name_en: "Alexandria", fee: 80, free_over: 2000, sort: 3, is_active: true },
  ];
  return safe("zones", () => publicClient().from("shipping_zones").select("*").eq("is_active", true).order("sort"), DEMO ? demo : []);
}

export async function getReviews(productId?: string, limit = 12): Promise<Review[]> {
  return safe<Review[]>(
    "reviews",
    () => {
      let q = publicClient().from("reviews").select("*, products(name_ar,name_en,slug,images)").eq("status", "published");
      if (productId) q = q.eq("product_id", productId);
      return q.order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
    },
    DEMO ? (DEMO_REVIEWS as unknown as Review[]) : [],
  );
}

export async function getSetting<K extends SettingsKey>(key: K) {
  const row = await safe<{ value: unknown } | null>("settings:" + key, () => publicClient().from("store_settings").select("value").eq("key", key).maybeSingle(), null);
  return withDefaults(key, row?.value);
}

/** Category plus all its descendants' ids. */
export function withChildren(cats: Category[], id: string): string[] {
  const out = [id];
  for (const c of cats) if (c.parent_id === id) out.push(...withChildren(cats, c.id));
  return out;
}

export type Ratings = Record<string, { avg: number; n: number }>;

/** Average rating per product from published reviews. */
export async function getRatings(): Promise<Ratings> {
  const rows = await safe<{ product_id: string | null; rating: number }[]>("ratings", () => publicClient().from("reviews").select("product_id,rating").eq("status", "published"), []);
  const out: Ratings = {};
  for (const r of rows) {
    if (!r.product_id) continue;
    const o = (out[r.product_id] ??= { avg: 0, n: 0 });
    o.avg = (o.avg * o.n + r.rating) / (o.n + 1);
    o.n += 1;
  }
  return out;
}
