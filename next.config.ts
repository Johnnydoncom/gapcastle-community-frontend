import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

/** Hosts that serve listing photos, avatars and category images to next/image. */
function imageRemotePatterns(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const patterns: Array<{ protocol: "http" | "https"; hostname: string; port?: string }> = [
    { protocol: "https", hostname: "images.unsplash.com" },
    // Demo member avatars from the backend's DemoCommunitySeeder.
    { protocol: "https", hostname: "i.pravatar.cc" },
    { protocol: "https", hostname: "community-api.gapcastle.com" },
    { protocol: "http", hostname: "localhost" },
    { protocol: "http", hostname: "127.0.0.1" },
  ];

  try {
    const backend = new URL(process.env.BACKEND_URL ?? "");
    patterns.push({ protocol: backend.protocol === "https:" ? "https" : "http", hostname: backend.hostname });
  } catch {
    // BACKEND_URL unset or invalid — the defaults above still apply.
  }

  return patterns;
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    // Image Optimization is off: the Vercel Free (Hobby) plan has a small optimisation quota.
    // <Image> still handles layout and lazy loading, but serves each file's original URL.
    unoptimized: true,
    remotePatterns: imageRemotePatterns(),
    // The local Laravel API serves photos from localhost; Next blocks private IPs by default.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Crawlers matching this get title, description, canonical and Open Graph tags in <head>
  // (blocking) instead of streamed into <body>. This is Next's default list plus Googlebot,
  // which Next leaves out because it runs JavaScript — but a canonical link outside <head>
  // is ignored in the raw HTML, and item/profile/category pages stream their metadata.
  htmlLimitedBots:
    /Googlebot|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot/i,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // "Home & Kitchen" was split into "Home & Living" and "Kitchen & Dining" (2026-11-23).
    return [
      { source: "/categories/home-kitchen", destination: "/categories/home-living", permanent: true },
      // The old combined /auth page became /login and /register (2026-11-23). The query string
      // (including ?next=) is carried over automatically.
      { source: "/auth", has: [{ type: "query", key: "mode", value: "join" }], destination: "/register", permanent: true },
      { source: "/auth", destination: "/login", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
