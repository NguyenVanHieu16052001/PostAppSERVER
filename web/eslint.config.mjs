import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  // Images here are inline data URLs, which next/image cannot optimise.
  { rules: { "@next/next/no-img-element": "off" } },
];
export default config;
