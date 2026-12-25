# Tính tiền và in hóa đơn

Chọn loại, nhập giá, in. Không quản lý hàng hóa. Hóa đơn và mẫu in lưu trên máy trước, rồi đồng bộ lên cloud.

## Phím tắt

| Phím | Tác dụng |
|---|---|
| `F1`-`F7` | Chọn loại hàng |
| `/` | Đổi không ghi, Nữ, Nam |
| số, `*`, `.` | `150` = 150.000đ, `150*2` = 2 cái. Dấu chấm là phân cách hàng nghìn: `5.000` = 5.000đ. Không có dấu chấm thì từ 10000 trở lên là số đồng đầy đủ: `12500` = 12.500đ |
| `Enter` | Thêm dòng |
| `-` | Dòng sắp nhập là hàng trả |
| `F8` | Lần lượt chọn các mức giảm nhanh (sửa trong Cài đặt), rồi bỏ. Gõ số trước thì giảm đúng số tiền đó |
| `%` | Gõ `15` rồi `%` để giảm 15% |
| `+` | Gõ `500` rồi `+`: khách đưa 500.000đ, tự tính tiền thối |
| `Delete` / `Esc` | Xóa dòng cuối / xóa số đang gõ |
| `F9` / `F10` | Lưu và in / chỉ lưu. `F9` khi hóa đơn trống sẽ in hóa đơn đang chờ |

Nhanh nhất: gõ `150` rồi `F9`.

## Đưa lên Vercel

Chạy trong thư mục `web`:

1. `npx vercel login`, rồi `npx vercel link` để tạo project.
2. `npx vercel env add APP_USERNAME production` (không phân biệt hoa thường), `npx vercel env add APP_PASSWORD production` (từ 6 ký tự) và `npx vercel env add AUTH_SECRET production` (từ 32 ký tự, tạo bằng `openssl rand -hex 32`).
3. Trên trang Vercel, mở project, tab **Storage**, tạo database **Neon** gói **Free** và nối với project. Vercel tự thêm `DATABASE_URL`.
4. `npx vercel deploy --prod`. Bảng dữ liệu được tạo tự động.

Nếu import từ GitHub: đặt **Root Directory** là `web` và **Production Branch** là nhánh có thư mục này. Bản preview mặc định đòi đăng nhập Vercel.

### Chi phí

Gói Vercel Hobby và Neon Free đều 0đ; vượt mức thì bị tạm dừng, không bị trừ tiền. Đừng bấm nâng cấp hay thêm thẻ. Để yên 10 phút app sẽ ngừng hỏi server cho database nghỉ; chạm vào là đồng bộ lại ngay. Lưu ý: điều khoản gói Hobby chỉ cho dùng cá nhân, phi thương mại.

Đổi tên hoặc mật khẩu rồi redeploy sẽ đăng xuất mọi thiết bị.

## Máy in

Máy in phải cài driver trên Windows. Vào **Cài đặt > Giấy in** chỉnh khổ và lề, bấm **In test**. Cũng ở đó có hướng dẫn tạo shortcut để in ngay không hiện hộp thoại.

## Chạy ở máy

```
npm install
copy .env.example .env.local
npm run dev
```

Điền `APP_PASSWORD` và `AUTH_SECRET` trong `.env.local`. Để trống `DATABASE_URL` thì dùng database tạm trong `.data/`.
