# Tính tiền và in hóa đơn

Chọn loại, nhập giá, in. Không quản lý hàng hóa. Hóa đơn và mẫu in lưu trên máy trước, rồi đồng bộ lên cloud.

## Phím tắt

| Phím | Tác dụng |
|---|---|
| `F1`-`F7` | Chọn loại hàng |
| `/` | Đổi không ghi, Nữ, Nam |
| số, `*`, `.` | `150` = 150.000đ, `150*2` = 2 cái, `12.5` = 12.500đ. Từ 10000 trở lên được hiểu là số đồng đầy đủ |
| `Enter` | Thêm dòng |
| `-` | Dòng sắp nhập là hàng trả |
| `F8` | Giảm 5%, 10%, bỏ. Gõ số trước thì giảm đúng số tiền đó |
| `%` | Gõ `15` rồi `%` để giảm 15% |
| `+` | Gõ `500` rồi `+`: khách đưa 500.000đ, tự tính tiền thối |
| `Delete` / `Esc` | Xóa dòng cuối / xóa số đang gõ |
| `F9` / `F10` | Lưu và in / chỉ lưu. `F9` khi hóa đơn trống sẽ in hóa đơn đang chờ |

Nhanh nhất: gõ `150` rồi `F9`.

## Đưa lên Vercel

1. Push nhánh lên GitHub, vào Vercel chọn **Add New > Project** và import repo.
2. **Root Directory** chọn `web`.
3. Thêm hai biến môi trường: `APP_PIN` (từ 6 ký tự) và `AUTH_SECRET` (từ 32 ký tự, tạo bằng `openssl rand -hex 32`).
4. Deploy, rồi vào tab **Storage**, tạo database **Neon** và nối với project. Vercel tự thêm `DATABASE_URL`.
5. Redeploy để nhận biến mới. Bảng dữ liệu được tạo tự động.

Đổi `APP_PIN` rồi redeploy sẽ đăng xuất mọi thiết bị.

## Máy in

Máy in phải cài driver trên Windows. Vào **Cài đặt > Giấy in** chỉnh khổ và lề, bấm **In test**. Cũng ở đó có hướng dẫn tạo shortcut để in ngay không hiện hộp thoại.

## Chạy ở máy

```
npm install
copy .env.example .env.local
npm run dev
```

Điền `APP_PIN` và `AUTH_SECRET` trong `.env.local`. Để trống `DATABASE_URL` thì dùng database tạm trong `.data/`.
