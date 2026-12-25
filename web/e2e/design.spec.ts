import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { keys, open, prints, synced } from "./helpers";

test("design a receipt: edit, drag, paste a picture, QR, then print to PDF", async ({ page, browser, baseURL }) => {
  await open(page);

  await page.getByRole("button", { name: "Cài đặt" }).click();
  await page.getByLabel("Ngân hàng").selectOption({ label: "Vietcombank" });
  await page.getByLabel("Số tài khoản").fill("0123456789");

  await page.getByRole("button", { name: "Mẫu in" }).click();
  const blocks = page.locator(".block");
  await blocks.first().click();
  await page.getByLabel("Nội dung").fill("Tiệm Áo Đẹp Thử Nghiệm");
  await page.getByLabel("Cỡ chữ").fill("18");
  await expect(blocks.first()).toContainText("Tiệm Áo Đẹp");

  // Drag the closing note above the shop name.
  const note = page.locator(".block[data-type=text]").last();
  await note.scrollIntoViewIfNeeded();
  const a = (await note.boundingBox())!;
  const b = (await blocks.first().boundingBox())!;
  await page.mouse.move(a.x + 40, a.y + 6);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y - 20, { steps: 4 });
  await page.mouse.move(b.x + 40, b.y + 3, { steps: 12 });
  await page.mouse.up();
  await expect(blocks.first()).toContainText("Cảm ơn quý khách");

  // Paste a coloured picture.
  await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 300;
    const g = c.getContext("2d")!;
    g.fillStyle = "#c02020";
    g.arc(450, 150, 140, 0, 7);
    g.fill();
    const blob = await new Promise<Blob>((r) => c.toBlob((x) => r(x!)));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "logo.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt }));
  });
  const img = page.locator(".block .r-img");
  await expect(img).toHaveCount(1);
  expect(
    await img.evaluate((el: HTMLImageElement) => {
      const c = document.createElement("canvas");
      c.width = el.naturalWidth;
      c.height = el.naturalHeight;
      const g = c.getContext("2d")!;
      g.drawImage(el, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      return { width: c.width, shades: [...new Set(d)].sort() };
    }),
  ).toEqual({ width: 576, shades: [0, 255] });
  await page.screenshot({ path: "test-results/editor.png" });

  await page.getByRole("button", { name: "In test" }).click();
  await expect.poll(() => prints(page)).toHaveLength(1);
  await synced(page);

  // Survives a reload and reaches a second device.
  await page.reload();
  await page.getByRole("button", { name: "Mẫu in" }).click();
  await expect(blocks.first()).toContainText("Cảm ơn quý khách");
  const other = await (await browser.newContext({ baseURL })).newPage();
  await open(other);
  await other.getByRole("button", { name: "Mẫu in" }).click();
  await expect(other.locator(".block .r-img")).toHaveCount(1, { timeout: 15_000 });

  // A real sale, printed to PDF the way Chrome would send it to the driver.
  await page.getByRole("button", { name: "Bán hàng" }).click();
  await keys(page, "F1", "/", "1", "5", "0", "*", "2", "Enter", "F6", "3", "5", "Enter");
  await page.screenshot({ path: "test-results/sale.png" });
  await keys(page, "F9");
  await expect.poll(() => prints(page)).toHaveLength(1);
  await page.pdf({ path: "test-results/receipt.pdf", preferCSSPageSize: true, printBackground: true });
  const pdf = readFileSync("test-results/receipt.pdf", "latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  const [, w, h] = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(pdf)!;
  expect(Math.abs((Number(w) / 72) * 25.4 - 80)).toBeLessThan(0.7);
  expect(Number(h)).toBeGreaterThan(Number(w));
  await page.emulateMedia({ media: "print" });
  await page.locator("#print-root").screenshot({ path: "test-results/receipt.png" });
});
