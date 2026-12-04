import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The family overview moved into the summer calendar.
  async redirects() {
    return [{ source: "/children", destination: "/summer", permanent: false }];
  },
  // Embedded Postgres (WASM) and the pg driver must be loaded by Node, not bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg", "playwright", "playwright-core", "unpdf"],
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
