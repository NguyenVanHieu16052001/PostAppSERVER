const field = (id: string, value: string) => id + String(value.length).padStart(2, "0") + value;

/** CRC-16/CCITT-FALSE, as EMVCo QR codes require. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .slice(0, 25);

/** Bank-transfer QR (NAPAS VietQR) with the amount filled in. */
export function vietQrPayload(o: { bin: string; account: string; amount: number; note: string }): string {
  const beneficiary = field("00", o.bin) + field("01", o.account);
  const body =
    field("00", "01") +
    field("01", "12") +
    field("38", field("00", "A000000727") + field("01", beneficiary) + field("02", "QRIBFTTA")) +
    field("53", "704") +
    field("54", String(o.amount)) +
    field("58", "VN") +
    field("62", field("08", plain(o.note))) +
    "6304";
  return body + crc16(body);
}

export const BANKS: [bin: string, name: string][] = [
  ["970436", "Vietcombank"],
  ["970415", "VietinBank"],
  ["970418", "BIDV"],
  ["970405", "Agribank"],
  ["970422", "MB Bank"],
  ["970407", "Techcombank"],
  ["970416", "ACB"],
  ["970432", "VPBank"],
  ["970423", "TPBank"],
  ["970403", "Sacombank"],
  ["970437", "HDBank"],
  ["970441", "VIB"],
  ["970443", "SHB"],
  ["970426", "MSB"],
  ["970448", "OCB"],
  ["970440", "SeABank"],
  ["970431", "Eximbank"],
  ["970449", "LPBank"],
  ["970428", "Nam A Bank"],
];
