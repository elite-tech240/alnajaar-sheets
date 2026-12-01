/** Sample catalogue used only when DEMO_DATA=1 (local preview without database access). */
import type { Category, Product, Variant } from "./types";

const cat = (id: string, slug: string, ar: string, en: string, sort: number, img: string, parent: string | null = null): Category => ({
  id, slug, name_ar: ar, name_en: en, sort, image_url: img, is_active: true, parent_id: parent,
});

export const DEMO_CATEGORIES: Category[] = [
  cat("c1", "bedding-sets", "أطقم مفارش", "Bedding sets", 1, "/images/bed-beige-embroidered.jpg"),
  cat("c2", "sheets", "ملايات", "Sheets", 2, "/images/bed-minimal-ivory.jpg"),
  cat("c3", "covers", "كفرات ولحافات", "Covers & duvets", 3, "/images/bed-cream-quilt.jpg"),
  cat("c4", "bath", "الحمّام", "Bath", 4, "/images/towels-hanging.jpg"),
  cat("c5", "kids", "أطفال", "Kids", 5, "/images/bed-pink-hearts.jpg", "c1"),
  cat("c6", "satin", "ساتان", "Satin", 6, "/images/satin-detail.jpg", "c2"),
  cat("c7", "towels", "فوط", "Towels", 7, "/images/towels-stacked.jpg", "c4"),
];

const SIZES: [string, string, string][] = [["سنجل", "Single", "120×200"], ["دبل", "Double", "160×200"], ["كينج", "King", "180×200"], ["سوبر كينج", "Super King", "200×200"]];
let vid = 0;
function variants(pid: string, colors: [string, string, string][], price: number, out: number[] = [], low: Record<number, number> = {}): Variant[] {
  const v: Variant[] = [];
  colors.forEach(([car, cen, hex], ci) =>
    SIZES.forEach(([sar, sen, dims], si) =>
      v.push({ id: `v${++vid}`, product_id: pid, size_ar: sar, size_en: sen, dims, color_ar: car, color_en: cen, color_hex: hex, sku: null, stock: out.includes(si) ? 0 : (low[si] ?? 12), price: price + si * 150, sort: ci * 10 + si }),
    ),
  );
  return v;
}

const p = (
  id: string, slug: string, ar: string, en: string, catId: string, price: number, compare: number | null, badgeAr: string | null, badgeEn: string | null,
  images: string[], vs: Variant[], extra: Partial<Product> = {},
): Product => ({
  id, slug, category_id: catId, name_ar: ar, name_en: en,
  desc_ar: "قطن ناعم بيتنفّس، وخياطة مزدوجة عشان يعيش سنين. الألوان ثابتة مع الغسيل.",
  desc_en: "Soft, breathable cotton with double stitching that lasts for years. Colourfast in the wash.",
  material_ar: "قطن 100٪", material_en: "100% cotton", price, compare_price: compare, badge_ar: badgeAr, badge_en: badgeEn, images,
  is_featured: true, is_active: true, created_at: new Date(2026, 10, 30 - Number(id.slice(1))).toISOString(), variants: vs,
  categories: null, keywords: [], is_new: !!badgeEn && badgeEn === "New", ...extra,
});

export const DEMO_PRODUCTS: Product[] = [
  p("p1", "layali-embroidered-set", "طقم «ليالي» المطرّز — 6 قطع", "Layali embroidered set — 6 pcs", "c1", 2450, null, "الأكتر مبيعاً", "Best seller", ["/images/bed-beige-embroidered.jpg", "/images/bed-cream-quilt.jpg"], variants("p1", [["بيج", "Beige", "#E6D8BF"], ["كريمي", "Cream", "#F3EAD7"]], 2450)),
  p("p2", "fitted-sheet-cotton", "ملاية بالأستك — قطن", "Fitted sheet — cotton", "c2", 640, 800, null, null, ["/images/bed-minimal-ivory.jpg", "/images/satin-detail.jpg"], variants("p2", [["عاجي", "Ivory", "#F4EEDF"], ["رمادي", "Grey", "#C8CED3"]], 640, [3], { 2: 3 })),
  p("p3", "jacquard-coverlet", "كوفرتة جاكار مبطّنة", "Quilted jacquard coverlet", "c3", 1890, null, "جديد", "New", ["/images/bed-cream-quilt.jpg", "/images/bed-beige-gauze.jpg"], variants("p3", [["كريمي", "Cream", "#EFE3C8"], ["بيج", "Beige", "#D9C6A6"]], 1890)),
  p("p4", "towel-set-3", "طقم بشاكير — 3 قطع", "Towel set — 3 pcs", "c4", 720, null, null, null, ["/images/towels-stacked.jpg", "/images/towels-hanging.jpg"], variants("p4", [["محايد", "Neutral", "#E7DCCB"], ["زيتي", "Olive", "#5E7A73"]], 720)),
  p("p5", "ward-ruffle-set", "طقم «ورد» بكشكشة", "Ward ruffled set", "c1", 1650, 1940, null, null, ["/images/bed-floral-peach.jpg", "/images/bed-pink-hearts.jpg"], variants("p5", [["خوخي", "Peach", "#F2C7B4"], ["بمبي", "Pink", "#F1D3D3"]], 1650, [0])),
  p("p6", "gauze-duvet-cover", "كفر لحاف شاش قطن", "Cotton gauze duvet cover", "c3", 1150, null, "جديد", "New", ["/images/bed-beige-gauze.jpg", "/images/bed-minimal-ivory.jpg"], variants("p6", [["رملي", "Sand", "#CDB79A"], ["عاجي", "Ivory", "#F4EEDF"]], 1150)),
  p("p7", "heavy-cotton-towel", "بشكير قطن تقيل", "Heavy cotton bath towel", "c7", 380, null, null, null, ["/images/towels-hanging.jpg", "/images/towels-stacked.jpg"], variants("p7", [["زيتي", "Olive", "#5E7A73"], ["محايد", "Neutral", "#E7DCCB"]], 380, [], { 1: 2 })),
  p("p8", "hearts-kids-set", "طقم «قلوب» للبنات", "Hearts kids set", "c5", 1250, null, null, null, ["/images/bed-pink-hearts.jpg", "/images/bed-floral-peach.jpg"], variants("p8", [["بمبي", "Pink", "#F1D3D3"]], 1250, [2, 3])),
  p("p9", "satin-sheet", "ملاية ساتان", "Satin sheet", "c6", 980, null, null, null, ["/images/satin-detail.jpg", "/images/bed-minimal-ivory.jpg"], variants("p9", [["عاجي", "Ivory", "#F3EBDD"], ["كحلي", "Navy", "#16212A"]], 980)),
];

DEMO_PRODUCTS.forEach((x) => {
  const c = DEMO_CATEGORIES.find((c) => c.id === x.category_id)!;
  x.categories = { slug: c.slug, name_ar: c.name_ar, name_en: c.name_en };
});
