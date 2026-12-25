import { expect, test } from "@playwright/test";
import { keys, open, prints, synced } from "./helpers";

test("keyboard only: sell, discount, return, cash, print, reprint", async ({ page }) => {
  await open(page);
  await keys(page, "F1", "/", "1", "5", "0", "*", "2", "Enter"); // 2 áo nữ
  await keys(page, "F2", "2", "0", "0", "Enter"); // 1 quần nữ
  await keys(page, "F3", "-", "5", "0", "Enter"); // return 1 váy
  await keys(page, "F8", "F8"); // 10%
  await expect(page.getByTestId("total")).toHaveText("405.000đ");
  await keys(page, "5", "0", "0", "+");
  await expect(page.getByTestId("change")).toHaveText("Thối 95.000");
  await keys(page, "F9", "F9"); // the second press must not save again
  await expect.poll(() => prints(page)).toHaveLength(1);
  const receipt = (await prints(page))[0];
  for (const t of ["Áo nữ", "Quần nữ", "Váy", "-50.000", "Giảm giá 10%", "405.000", "Tiền thối", "95.000"]) {
    expect(receipt).toContain(t);
  }
  await synced(page);

  await page.getByRole("button", { name: "Hóa đơn", exact: true }).click();
  const row = page.locator(".invoices button", { hasText: "405.000" });
  await expect(row).toHaveCount(1);
  await row.click();
  await page.getByRole("button", { name: "In lại" }).click();
  await expect.poll(() => prints(page)).toHaveLength(2);
  expect((await prints(page))[1]).toBe(receipt);

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Hủy hóa đơn" }).click();
  await expect(page.locator(".r-void").first()).toBeVisible();
});

test("shortest path: price then F9", async ({ page }) => {
  await open(page);
  await keys(page, "7", "7", "F9");
  await expect.poll(() => prints(page)).toHaveLength(1);
  expect((await prints(page))[0]).toContain("77.000");
});

test("draft survives a reload, deleting can be undone", async ({ page }) => {
  await open(page);
  await keys(page, "1", "2", "3", "Enter");
  await page.reload();
  await expect(page.getByTestId("total")).toHaveText("123.000đ");
  await keys(page, "Delete");
  await expect(page.getByTestId("total")).toHaveText("0đ");
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(page.getByTestId("total")).toHaveText("123.000đ");
});

test("offline sales are kept and sent once", async ({ page, context }) => {
  await open(page);
  await synced(page);
  await context.setOffline(true);
  await keys(page, "3", "3", "1", "F10");
  await keys(page, "3", "3", "2", "F10");
  await expect(page.getByTestId("status")).toContainText("2 chờ gửi", { timeout: 15_000 });
  await context.setOffline(false);
  await synced(page);
  const now = Date.now();
  const q = new URLSearchParams({
    from: new Date(now - 3_600_000).toISOString(),
    to: new Date(now + 3_600_000).toISOString(),
  });
  const { invoices } = await (await page.request.get(`/api/invoices?${q}`)).json();
  const mine = invoices.map((i: { total: number }) => i.total).filter((t: number) => t === 331_000 || t === 332_000);
  expect(mine.sort()).toEqual([331_000, 332_000]);
});

test("phone sends an invoice, PC prints it once", async ({ page, browser, baseURL }) => {
  const phoneCtx = await browser.newContext({ baseURL, viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  await Promise.all([open(page), open(phone)]);
  await phone.getByRole("button", { name: "Áo" }).tap();
  for (const k of ["9", "1", "1"]) await phone.getByRole("button", { name: k, exact: true }).tap();
  await phone.getByRole("button", { name: "Thêm", exact: true }).tap();
  await expect(phone.locator(".mini")).toBeInViewport();
  await expect(phone.locator(".mini")).toContainText("911.000");
  await phone.screenshot({ path: "test-results/phone.png" });
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await phone.getByRole("button", { name: "Gửi PC in" }).tap();
  const banner = page.locator(".waiting");
  await expect(banner).toContainText("911.000", { timeout: 20_000 });
  await banner.click();
  await expect.poll(() => prints(page)).toHaveLength(1);
  expect((await prints(page))[0]).toContain("911.000");
  await expect(banner).toBeHidden();
  await phoneCtx.close();
});

test("login guards everything and guessing is limited", async ({ page, request, playwright, baseURL }) => {
  await page.goto("/");
  await page.getByLabel("Tên đăng nhập").fill("admin");
  await page.getByLabel("Mật khẩu").fill("e2e-pass"); // password is case-sensitive
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.locator(".login [role=alert]")).toHaveText("Sai tên đăng nhập hoặc mật khẩu");
  const tryLogin = async (username: string, password: string) =>
    (await request.post("/api/login", { data: { username, password }, headers: { "x-real-ip": "8.8.8.8" } })).status();
  expect(await tryLogin("someone", "e2e-Pass")).toBe(401);
  expect((await request.post("/api/sync", { data: { since: 0, docs: [] } })).status()).toBe(401);
  expect((await request.get("/api/invoices")).status()).toBe(401);
  const forged = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { cookie: `pos_session=${Date.now() + 1e9}.${"0".repeat(64)}` },
  });
  expect((await forged.post("/api/sync", { data: { since: 0, docs: [] } })).status()).toBe(401);
  const guesser = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "x-real-ip": "9.9.9.9" } });
  const codes: number[] = [];
  for (let i = 0; i < 9; i++) codes.push((await guesser.post("/api/login", { data: { username: "admin", password: `bad${i}` } })).status());
  expect(codes.slice(0, 8)).toEqual(Array(8).fill(401));
  expect(codes[8]).toBe(429);
  expect((await guesser.post("/api/login", { data: { username: "admin", password: "e2e-Pass" } })).status()).toBe(429);
  for (const name of ["ADMIN", " Admin "]) expect(await tryLogin(name, "e2e-Pass")).toBe(200);
});

test("server refuses an invoice whose total is wrong", async ({ page }) => {
  await open(page);
  const data = {
    id: "bad", code: "X", createdAt: new Date().toISOString(), updatedAt: 1,
    lines: [{ name: "Áo", price: 1000, qty: 1 }], discount: null,
    subtotal: 1000, discountAmount: 0, total: 5, cash: null, status: "active", printQueued: false,
  };
  const res = await page.request.post("/api/sync", { data: { since: 0, docs: [{ kind: "invoice", data }] } });
  expect((await res.json()).rejected).toEqual([0]);
});

test("an untouched screen stops polling and wakes on the first touch", async ({ page }) => {
  await page.clock.install();
  await open(page);
  let calls = 0;
  page.on("request", (r) => r.url().endsWith("/api/sync") && calls++);
  const pass = async (seconds: number) => {
    for (let i = 0; i < seconds; i += 10) {
      await page.clock.runFor(10_000);
      await page.waitForTimeout(40);
    }
  };
  await pass(60);
  expect(calls).toBeGreaterThan(2);
  await pass(600);
  calls = 0;
  await pass(120);
  expect(calls).toBe(0);
  await page.mouse.move(200, 200);
  await expect.poll(() => calls).toBeGreaterThan(0);
});

test("dots group thousands, discounts are one tap and configurable", async ({ page }) => {
  await open(page);
  const display = page.getByTestId("display");
  await keys(page, "1", "5", "0");
  await expect(display).toContainText("150.000");
  await keys(page, "Escape", "5");
  await page.getByRole("button", { name: "000", exact: true }).click();
  await expect(display).toContainText("5.000");
  await keys(page, "Enter");
  await expect(page.getByTestId("total")).toHaveText("5.000đ");
  await keys(page, "9", "5", ".", "0", "0", "0", "Enter"); // 100.000 in all
  await page.getByRole("button", { name: "-10%", exact: true }).click();
  await expect(page.getByTestId("total")).toHaveText("90.000đ");
  await page.getByRole("button", { name: "-10%", exact: true }).click();
  await expect(page.getByTestId("total")).toHaveText("100.000đ");
  await keys(page, "3", "0");
  await page.getByRole("button", { name: "Số tiền" }).click();
  await expect(page.getByTestId("total")).toHaveText("70.000đ");

  await page.getByRole("button", { name: "Cài đặt" }).click();
  await page.getByLabel("Mức giảm mới").fill("20.000");
  await page.getByRole("button", { name: "Thêm tiền" }).click();
  await synced(page);
  await page.reload();
  await page.getByRole("button", { name: "-20K", exact: true }).click();
  await expect(page.getByTestId("total")).toHaveText("80.000đ");
  await page.screenshot({ path: "test-results/discount.png" });
});
