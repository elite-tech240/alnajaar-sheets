/** Storefront content the admin controls. Stored in store_settings (key/value). These are the defaults. */

export type L2 = { ar: string; en: string };

export type Slide = { id: string; img: string; tag: L2; title: L2; text: L2; cta: L2; href: string; active: boolean };
export type HomeSectionKey = "categories" | "perks" | "best" | "finder" | "craft" | "bride" | "compare" | "reviews" | "rooms" | "faq" | "newsletter";
export type HomeSection = { key: HomeSectionKey; on: boolean };
export type Faq = { id: string; q: L2; a: L2 };

export type Storefront = {
  bar: { on: boolean; text: L2 };
  slides: Slide[];
  sections: HomeSection[];
  faq: Faq[];
};

export type PaymentKind = "cod" | "instapay" | "wallet";
export type PaymentMethod = { id: string; kind: PaymentKind; on: boolean; name: L2; account: string; holder: string; note: L2; max: number; link?: string; deposit?: Deposit };
/** Cash on delivery only: a share of the total transferred up front to confirm the order. min = only for orders from this total (0 = every order). */
export type Deposit = { on: boolean; percent: number; min: number };

/** Deposit owed for an order total, or 0. */
export function depositFor(m: PaymentMethod | null | undefined, total: number) {
  const d = m?.kind === "cod" ? m.deposit : undefined;
  if (!d?.on || total < (d.min || 0)) return 0;
  return Math.ceil((total * Math.min(Math.max(d.percent, 0), 100)) / 100);
}

export type StoreInfo = {
  name: L2;
  whatsapp: string;
  email: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  payments: PaymentMethod[];
  returnDays: number;
  policies: { shipping: L2; returns: L2; privacy: L2 };
  messages: Messages;
};

/** WhatsApp message templates. {name}, {order} … are filled in from the order when the message is sent. */
export type MessageKey = "confirm" | "edited" | "receipt" | "shipped" | "thanks";
export type Messages = Record<MessageKey, L2>;

export type OfferKind = "free_ship" | "qty" | "amount" | "sitewide";
export type OfferRule = { id: string; on: boolean; kind: OfferKind; name: L2; percent: number; min: number; starts: string; ends: string };

export type AutoOffers = {
  rules: OfferRule[];
  firstOrder: { on: boolean; percent: number };
};

export const SECTION_LABEL: Record<HomeSectionKey, L2> = {
  categories: { ar: "دواير الأقسام", en: "Category circles" },
  perks: { ar: "مميزات الشراء", en: "Shopping perks" },
  best: { ar: "الأكتر مبيعاً", en: "Best sellers" },
  finder: { ar: "الطقم المظبوط لسريرك", en: "Find the right set" },
  craft: { ar: "التفاصيل اللي بتفرق", en: "The details that matter" },
  bride: { ar: "جهاز العروسة", en: "Bridal bundle" },
  compare: { ar: "مقارنة الخامات", en: "Fabric comparison" },
  reviews: { ar: "آراء العملاء", en: "Customer reviews" },
  rooms: { ar: "التسوّق حسب الأوضة", en: "Shop by room" },
  faq: { ar: "أسئلة متكررة", en: "FAQ" },
  newsletter: { ar: "خصم أول طلب", en: "First-order discount" },
};

export const DEFAULT_STOREFRONT: Storefront = {
  bar: { on: true, text: { ar: "توصيل مجاني فوق 1500 ج.م · الدفع عند الاستلام · إرجاع ١٤ يوم", en: "Free delivery over 1,500 EGP · Cash on delivery · 14-day returns" } },
  slides: [
    {
      id: "s1", img: "/images/bed-cream-quilt.jpg", href: "/shop", active: true,
      tag: { ar: "تشكيلة الشتا", en: "Winter collection" },
      title: { ar: "دفا وفخامة لكل ليلة", en: "Warmth and luxury, every night" },
      text: { ar: "كوفرتات جاكار مبطّنة، بكل المقاسات.", en: "Quilted jacquard coverlets, in every size." },
      cta: { ar: "تشكيلة الشتا", en: "Winter collection" },
    },
    {
      id: "s2", img: "/images/bed-beige-embroidered.jpg", href: "/shop", active: true,
      tag: { ar: "الأكتر مبيعاً", en: "Best seller" },
      title: { ar: "طقم «ليالي» المطرّز", en: "The Layali embroidered set" },
      text: { ar: "تطريز دهبي ناعم على قطن، ٦ قطع كاملة.", en: "Soft gold embroidery on cotton, a full 6-piece set." },
      cta: { ar: "تفاصيل الطقم", en: "See the set" },
    },
    {
      id: "s3", img: "/images/satin-detail.jpg", href: "/shop", active: true,
      tag: { ar: "جهاز العروسة", en: "Bridal" },
      title: { ar: "باقة العروسة الكاملة", en: "The complete bridal bundle" },
      text: { ar: "كل الاحتياجات في طلب واحد، وتغليف هدية مجاني.", en: "Everything you need in one order, with free gift wrapping." },
      cta: { ar: "تفاصيل الباقة", en: "See the bundle" },
    },
  ],
  sections: (["categories", "perks", "best", "finder", "craft", "bride", "compare", "reviews", "rooms", "faq", "newsletter"] as HomeSectionKey[]).map((key) => ({ key, on: true })),
  faq: [
    { id: "f1", q: { ar: "التوصيل بياخد قد إيه؟", en: "How long does delivery take?" }, a: { ar: "24–48 ساعة في القاهرة والجيزة، و3–5 أيام لباقي المحافظات.", en: "24–48 hours in Cairo and Giza, 3–5 days elsewhere." } },
    { id: "f2", q: { ar: "إزاي أعرف المقاس المناسب لسريري؟", en: "How do I find the right size for my bed?" }, a: { ar: "بقياس طول وعرض المرتبة ومقارنتها بالأبعاد المكتوبة جنب كل مقاس.", en: "Measure your mattress and compare it with the dimensions listed next to each size." } },
    { id: "f3", q: { ar: "ينفع أرجّع أو أبدّل المنتج؟", en: "Can I return or exchange a product?" }, a: { ar: "أيوه، خلال 14 يوم لو المنتج في تغليفه الأصلي.", en: "Yes, within 14 days if it's in its original packaging." } },
    { id: "f4", q: { ar: "إيه طرق الدفع المتاحة؟", en: "What payment methods do you accept?" }, a: { ar: "الدفع عند الاستلام حالياً، والكارت والتقسيط قريب.", en: "Cash on delivery for now; cards and instalments are coming soon." } },
    { id: "f5", q: { ar: "الألوان بتبهت مع الغسيل؟", en: "Do the colours fade in the wash?" }, a: { ar: "لا، الصبغة ثابتة. الغسيل على 40 درجة ومن غير مبيّض.", en: "No, the dye is colourfast. Wash at 40°C without bleach." } },
  ],
};

export const DEFAULT_STORE: StoreInfo = {
  name: { ar: "النجار للمفروشات", en: "Alnajaar Sheets" },
  whatsapp: "",
  email: "",
  instagram: "",
  facebook: "",
  tiktok: "",
  payments: [
    { id: "cod", kind: "cod", on: true, name: { ar: "الدفع عند الاستلام", en: "Cash on delivery" }, account: "", holder: "", note: { ar: "الفحص الأول وبعدين الدفع", en: "Check your order, then pay" }, max: 10000 },
  ],
  returnDays: 14,
  policies: {
    shipping: { ar: "التوصيل خلال 24–48 ساعة في القاهرة والجيزة، و3–5 أيام لباقي المحافظات.", en: "Delivery within 24–48 hours in Cairo and Giza, 3–5 days elsewhere." },
    returns: { ar: "تقدر ترجّع أو تبدّل خلال 14 يوم لو المنتج في تغليفه الأصلي.", en: "Returns and exchanges within 14 days in original packaging." },
    privacy: { ar: "بنستخدم بياناتك عشان نوصّلك الطلب بس.", en: "We only use your details to deliver your order." },
  },
  messages: {
    confirm: {
      ar: "أهلاً {name} 👋\nشكراً لطلبك من {store}! دي تفاصيل طلب رقم #{order}:\n\n{items}\n\n{discount}\nالتوصيل: {shipping}\nالإجمالي: {total} — {payment}\n{deposit}\nالعنوان: {address}\n\nلو كل البيانات مظبوطة، الرد بـ «تمام» لتأكيد الطلب 🙏",
      en: "Hi {name} 👋\nThank you for ordering from {store}! Here are the details of order #{order}:\n\n{items}\n\n{discount}\nDelivery: {shipping}\nTotal: {total} — {payment}\n{deposit}\nAddress: {address}\n\nIf everything is correct, reply “OK” to confirm your order 🙏",
    },
    edited: {
      ar: "أهلاً {name} 👋\nطلبك رقم #{order} من {store} اتعدّل، ودي التفاصيل الجديدة:\n\n{items}\n\n{discount}\nالتوصيل: {shipping}\nالإجمالي: {total} — {payment}\n{deposit}\nالعنوان: {address}\n\nلو كل البيانات مظبوطة، الرد بـ «تمام» لتأكيد الطلب 🙏",
      en: "Hi {name} 👋\nYour order #{order} from {store} has been updated. Here are the new details:\n\n{items}\n\n{discount}\nDelivery: {shipping}\nTotal: {total} — {payment}\n{deposit}\nAddress: {address}\n\nIf everything is correct, reply “OK” to confirm your order 🙏",
    },
    receipt: { ar: "إيصال تحويل طلب رقم {order}", en: "Transfer receipt for order {order}" },
    shipped: {
      ar: "أهلاً {name} 👋\nطلبك رقم #{order} من {store} اتشحن 🚚 وهيوصلك قريب.\n\nالمطلوب عند الاستلام: {due}\nتتبّع الطلب من هنا: {track}",
      en: "Hi {name} 👋\nYour order #{order} from {store} is on its way 🚚\n\nDue on delivery: {due}\nTrack it here: {track}",
    },
    thanks: {
      ar: "أهلاً {name} 💛\nطلبك #{order} وصلك؟ نتمنى يكون عجبك!\nرأيك بيفرق معانا جداً، وتقدر تقيّم المنتج من هنا في دقيقة:\n{review}\n\nشكراً إنك اخترت {store} 🙏",
      en: "Hi {name} 💛\nDid order #{order} arrive? We hope you love it!\nYour opinion means a lot — you can review it here in a minute:\n{review}\n\nThank you for choosing {store} 🙏",
    },
  },
};

/** Fills {key} placeholders; a line that ends up empty (e.g. no discount) is dropped, and blank lines never double up. */
export function fillMessage(tpl: string, vars: Record<string, string>) {
  const out = tpl.split("\n").map((l) => {
    const keys = [...l.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const filled = l.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return keys.length && keys.every((k) => k in vars && !vars[k]) && !filled.trim() ? null : filled;
  });
  return out.filter((l): l is string => l !== null).filter((l, i, a) => l.trim() !== "" || (i > 0 && a[i - 1].trim() !== "")).join("\n").trim();
}

export const DEFAULT_OFFERS: AutoOffers = {
  rules: [
    { id: "free-ship", on: true, kind: "free_ship", name: { ar: "توصيل مجاني", en: "Free delivery" }, percent: 0, min: 1500, starts: "", ends: "" },
  ],
  firstOrder: { on: true, percent: 10 },
};

/** Rules that apply today (switched on and within their dates). */
export function activeRules(o: AutoOffers, today = new Date().toISOString().slice(0, 10)) {
  return o.rules.filter((r) => r.on && (!r.starts || today >= r.starts) && (!r.ends || today <= r.ends));
}

export const SETTINGS_DEFAULTS = { storefront: DEFAULT_STOREFRONT, store: DEFAULT_STORE, offers: DEFAULT_OFFERS } as const;
export type SettingsKey = keyof typeof SETTINGS_DEFAULTS;

/** Merge a stored value over its default so new fields always have a value; older saved shapes are converted. */
export function withDefaults<K extends SettingsKey>(key: K, stored: unknown): (typeof SETTINGS_DEFAULTS)[K] {
  const base = SETTINGS_DEFAULTS[key];
  if (!stored || typeof stored !== "object") return base;
  const v = { ...base, ...(stored as object) } as Record<string, unknown>;
  if (key === "offers" && !Array.isArray((stored as Record<string, unknown>).rules)) {
    const old = stored as { freeShipOver?: { on: boolean; value: number }; bundle?: { on: boolean; percent: number; min: number } };
    const rules: OfferRule[] = [];
    if (old.freeShipOver) rules.push({ id: "free-ship", on: old.freeShipOver.on, kind: "free_ship", name: { ar: "توصيل مجاني", en: "Free delivery" }, percent: 0, min: old.freeShipOver.value, starts: "", ends: "" });
    if (old.bundle) rules.push({ id: "bundle", on: old.bundle.on, kind: "qty", name: { ar: "خصم الكمية", en: "Quantity discount" }, percent: old.bundle.percent, min: old.bundle.min, starts: "", ends: "" });
    v.rules = rules.length ? rules : DEFAULT_OFFERS.rules;
    delete v.freeShipOver;
    delete v.bundle;
  }
  if (key === "store") v.messages = { ...DEFAULT_STORE.messages, ...((stored as { messages?: object }).messages ?? {}) };
  if (key === "store" && !Array.isArray((stored as Record<string, unknown>).payments)) {
    const old = stored as { codOn?: boolean; codMax?: number };
    v.payments = [{ ...DEFAULT_STORE.payments[0], on: old.codOn ?? true, max: old.codMax ?? 10000 }];
  }
  return v as (typeof SETTINGS_DEFAULTS)[K];
}
