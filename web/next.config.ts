import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite is only the local stand-in for Neon; keep it out of the bundle.
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingExcludes: { "/api/*": ["./node_modules/@electric-sql/**"] },
  turbopack: { root: __dirname },
};

export default config;
