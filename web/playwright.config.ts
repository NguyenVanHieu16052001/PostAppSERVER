import { defineConfig } from "@playwright/test";

// Two servers, each with its own in-memory database, so sales tests and
// designer tests can run side by side. Run `npm run build` first.
const server = (port: number) => ({
  command: `npx next start -p ${port}`,
  port,
  reuseExistingServer: false,
  env: {
    APP_USERNAME: "admin",
    APP_PASSWORD: "e2e-Pass",
    AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-00",
    DATABASE_URL: "",
    PGLITE_DIR: "memory://",
  },
});
const target = (port: number) => ({ baseURL: `http://localhost:${port}` });

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  use: { channel: "chrome", viewport: { width: 1280, height: 760 }, screenshot: "only-on-failure" },
  projects: [
    { name: "sale", testMatch: "sale.spec.ts", use: target(3101) },
    { name: "design", testMatch: "design.spec.ts", use: target(3102), fullyParallel: false },
  ],
  webServer: [server(3101), server(3102)],
});
