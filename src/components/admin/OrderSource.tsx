import { ChatBubbleOvalLeftEllipsisIcon, GlobeAltIcon, PhoneIcon } from "@heroicons/react/24/outline";

export type OrderSource = "website" | "facebook" | "instagram" | "tiktok" | "whatsapp" | "phone";
export const ORDER_SOURCES: OrderSource[] = ["website", "facebook", "instagram", "tiktok", "whatsapp", "phone"];

export const SOURCE_NAME: Record<OrderSource, [string, string]> = {
  website: ["الموقع", "Website"],
  facebook: ["فيسبوك", "Facebook"],
  instagram: ["إنستجرام", "Instagram"],
  tiktok: ["تيك توك", "TikTok"],
  whatsapp: ["واتساب", "WhatsApp"],
  phone: ["تليفون", "Phone"],
};

/** Platform colours, used for the mark, chip and chart bar. */
export const SOURCE_TONE: Record<OrderSource, { mark: string; chip: string; bar: string }> = {
  website: { mark: "bg-ink text-gold-light", chip: "bg-soft text-text", bar: "#16212A" },
  facebook: { mark: "bg-[#1877F2] text-white", chip: "bg-[#E7F0FD] text-[#0B4FAE]", bar: "#1877F2" },
  instagram: { mark: "bg-[linear-gradient(45deg,#F9A825,#E1306C_55%,#8134AF)] text-white", chip: "bg-[#FCE7F0] text-[#A0234F]", bar: "#E1306C" },
  tiktok: { mark: "bg-[#111] text-white shadow-[inset_-2px_0_0_#25F4EE,inset_2px_0_0_#FE2C55]", chip: "bg-[#EDEDED] text-[#111]", bar: "#111111" },
  whatsapp: { mark: "bg-[#25D366] text-white", chip: "bg-[#E3F8EA] text-[#11733A]", bar: "#25D366" },
  phone: { mark: "bg-[#B8913F] text-white", chip: "bg-gold-pale text-gold-text", bar: "#B8913F" },
};

const GLYPH: Partial<Record<OrderSource, string>> = { facebook: "f", instagram: "IG", tiktok: "TT" };

/** Small round platform mark — a letter or a generic icon, no brand logos. */
export function SourceMark({ s, size = "size-7" }: { s: OrderSource; size?: string }) {
  const Icon = s === "website" ? GlobeAltIcon : s === "phone" ? PhoneIcon : s === "whatsapp" ? ChatBubbleOvalLeftEllipsisIcon : null;
  return (
    <span aria-hidden="true" className={`inline-flex flex-none items-center justify-center rounded-full text-[11px] font-black ${size} ${SOURCE_TONE[s].mark}`} dir="ltr">
      {Icon ? <Icon className="size-[60%]" /> : GLYPH[s]}
    </span>
  );
}

export function SourceChip({ s, lang }: { s: OrderSource; lang: "ar" | "en" }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full py-0.5 ps-0.5 pe-2.5 text-xs font-semibold ${SOURCE_TONE[s].chip}`}>
      <SourceMark s={s} size="size-5" />{SOURCE_NAME[s][lang === "ar" ? 0 : 1]}
    </span>
  );
}
