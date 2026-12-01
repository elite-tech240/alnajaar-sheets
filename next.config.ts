import type { NextConfig } from "next";

const supabaseHost = new URL(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://suxazqgoumbeqyazornz.supabase.co",
).hostname;

const demo = process.env.NEXT_PUBLIC_DEMO_DATA === "1";

const nextConfig: NextConfig = {
  turbopack: {
    // the offline demo client (sample orders, customers…) is only bundled for local previews
    resolveAlias: { "@demo-client": demo ? "./src/lib/demoClient.ts" : "./src/lib/demoClientStub.ts" },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }],
  },
  async redirects() {
    return [{ source: "/", destination: "/ar", permanent: false }];
  },
};

export default nextConfig;
