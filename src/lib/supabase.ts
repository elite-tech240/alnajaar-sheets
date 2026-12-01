import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Read-only public client for server components (no session). */
export function publicClient(): SupabaseClient {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

let browser: SupabaseClient | null = null;

/** Browser client: keeps the admin session in localStorage. With NEXT_PUBLIC_DEMO_DATA=1 it is an offline stand-in. */
export function browserClient(): SupabaseClient {
  if (!browser) {
    if (process.env.NEXT_PUBLIC_DEMO_DATA === "1") {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- demo-only module, kept out of normal builds
      browser = require("./demoClient").demoClient() as unknown as SupabaseClient;
    } else browser = createClient(url, key);
  }
  return browser;
}

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http") || path.startsWith("/")) return path;
  return `${url}/storage/v1/object/public/product-images/${path}`;
}
