import { expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    prints: string[];
  }
}

/** Logs in, with window.print replaced by a recorder of what would be printed. */
export async function open(page: Page) {
  await page.addInitScript(() => {
    window.prints = [];
    window.print = () => window.prints.push(document.getElementById("print-root")?.innerText ?? "");
  });
  await page.goto("/");
  await page.getByLabel("Tên đăng nhập").fill("admin");
  await page.getByLabel("Mật khẩu").fill("e2e-Pass");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByTestId("status")).toBeVisible();
}

export const prints = (page: Page) => page.evaluate(() => window.prints);
export const keys = async (page: Page, ...list: string[]) => {
  for (const k of list) await page.keyboard.press(k);
};
export const synced = (page: Page) => expect(page.getByTestId("status")).toHaveText("Đã đồng bộ", { timeout: 15_000 });
