export type Lang = "ar" | "en";

export type Category = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  sort: number;
  image_url: string | null;
  is_active: boolean;
  parent_id?: string | null;
};

export type Variant = {
  id: string;
  product_id: string;
  size_ar: string;
  size_en: string;
  dims: string | null;
  color_ar: string;
  color_en: string;
  color_hex: string;
  sku: string | null;
  stock: number;
  price: number | null;
  sort: number;
};

export type Product = {
  id: string;
  slug: string;
  category_id: string | null;
  name_ar: string;
  name_en: string;
  desc_ar: string | null;
  desc_en: string | null;
  material_ar: string | null;
  material_en: string | null;
  price: number;
  compare_price: number | null;
  badge_ar: string | null;
  badge_en: string | null;
  images: string[];
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  keywords?: string[];
  is_new?: boolean;
  variants?: Variant[];
  categories?: Pick<Category, "slug" | "name_ar" | "name_en"> | null;
};

export type Zone = {
  id: string;
  name_ar: string;
  name_en: string;
  fee: number;
  free_over: number | null;
  sort: number;
  is_active: boolean;
};

export type OrderStatus = "new" | "packed" | "shipped" | "delivered" | "cancelled" | "returned";
export type PaymentStatus = "pending" | "paid" | "refunded";

export type OrderItem = {
  id: string;
  product_id?: string | null;
  variant_id?: string | null;
  name_ar: string;
  name_en: string;
  variant_label: string;
  unit_price: number;
  qty: number;
  line_total: number;
  returned_qty?: number;
};

export type Order = {
  id: string;
  order_number: number;
  customer_name: string;
  phone: string;
  email: string | null;
  governorate: string;
  area: string;
  address: string;
  notes: string | null;
  payment_method: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  gift_wrap: boolean;
  subtotal: number;
  shipping: number;
  total: number;
  discount?: number;
  coupon_code?: string | null;
  cancel_reason?: string | null;
  refund_amount?: number;
  deposit_amount?: number;
  deposit_paid_at?: string | null;
  return_reason?: string | null;
  returned_at?: string | null;
  source?: "website" | "facebook" | "instagram" | "tiktok" | "whatsapp" | "phone";
  created_at: string;
  order_items?: OrderItem[];
};

export type Review = {
  id: string;
  product_id: string | null;
  name: string;
  city: string | null;
  rating: number;
  body: string;
  status: "pending" | "published" | "hidden";
  pinned: boolean;
  reply: string | null;
  source?: "site" | "facebook" | "instagram" | "tiktok" | "whatsapp";
  handle?: string | null;
  source_url?: string | null;
  created_at: string;
  products?: { name_ar: string; name_en: string; slug: string; images: string[] } | null;
};

export type Coupon = {
  id: string;
  code: string;
  kind: "percent" | "fixed" | "free_ship";
  value: number;
  min_total: number;
  starts_at: string | null;
  ends_at: string | null;
  max_uses: number | null;
  used: number;
  is_active: boolean;
  created_at: string;
};

export type Customer = {
  phone: string;
  name: string | null;
  email: string | null;
  notes: string | null;
  block_cod: boolean;
  created_at: string;
};

export const pick = <T extends Record<string, unknown>>(row: T, field: string, lang: Lang): string =>
  String(row[`${field}_${lang}`] ?? row[`${field}_ar`] ?? "");
