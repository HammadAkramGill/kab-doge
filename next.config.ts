import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  async headers() {
    return [
      {
        // don't leak bill links to other sites through the Referer header
        source: "/:path*",
        headers: [{ key: "Referrer-Policy", value: "same-origin" }],
      },
      {
        // bill pages and their images are private links: keep them out of search engines
        source: "/b/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
