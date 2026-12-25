import { expect, it } from "vitest";
import { crc16, vietQrPayload } from "@/lib/vietqr";

it("crc16 matches the CCITT-FALSE check value", () => expect(crc16("123456789")).toBe("29B1"));

it("builds a dynamic transfer payload", () => {
  const p = vietQrPayload({ bin: "970403", account: "0011012345678", amount: 180_000, note: "HD 1" });
  expect(p).toMatch(/^000201010212/);
  expect(p).toContain("0010A000000727");
  expect(p).toContain("0006970403" + "0113" + "0011012345678");
  expect(p).toContain("0208QRIBFTTA" + "5303704" + "5406180000" + "5802VN");
  expect(p).toContain("62080804HD 1");
  expect(p.slice(-4)).toBe(crc16(p.slice(0, -4)));
});

it("strips accents and symbols from the note", () =>
  expect(vietQrPayload({ bin: "970403", account: "1", amount: 1, note: "Hóa đơn #5" })).toContain("0809Hoa don 5"));
