# Quản lý kho máy 2 thì

Web quản lý cho shop/xưởng bán và sửa máy 2 thì (máy cưa, máy cắt cỏ, máy thổi lá...):
bán máy theo mã nội bộ (không cần seri/mã vạch hãng), hồ sơ bảo hành theo tên + số điện thoại khách,
phiếu sửa/bảo hành, kho phụ tùng với tương thích model, sổ kho append-only, tổng giá trị tồn kho theo giá vốn.

Công nghệ: Next.js (App Router) + TypeScript + PostgreSQL (Neon) + Drizzle ORM. Deploy trên Vercel.

## Chức năng chính

- Đăng nhập, phân quyền sẵn 3 vai: chủ shop / bán hàng / kỹ thuật (dùng một mình thì chỉ cần tài khoản chủ shop).
- Dashboard: giá trị tồn kho, máy tồn, phụ tùng sắp hết, phiếu sửa đang chờ/quá hẹn, doanh thu.
- Danh mục hãng/model/máy/phụ tùng/dịch vụ, mã OEM/mã thay thế, tương thích phụ tùng ↔ model.
- Nhập kho: máy từng chiếc mã nội bộ tự sinh `MAY-000001` (seri hãng tùy chọn), phụ tùng theo số lượng, giá vốn bình quân di động.
- Sổ kho append-only: không sửa/xóa dòng cũ, sai thì ghi dòng đảo có lý do.
- Bán hàng: bán máy bắt buộc tên khách + SĐT, tự sinh mã bảo hành `BH-000001`, hạn bảo hành từ ngày giao, in phiếu bán/bảo hành.
- Tra bảo hành bằng SĐT, tên khách, mã bảo hành, mã máy hoặc seri nếu có.
- Phiếu sửa: tiếp nhận (máy mua tại shop theo mã bảo hành, hoặc máy ngoài), báo giá/duyệt, trạng thái, phụ tùng chỉ trừ kho khi xác nhận dùng, sửa bảo hành không tính tiền phần được bảo hành nhưng vẫn trừ kho và ghi chi phí, cọc/thanh toán, hẹn trả, in phiếu.
- Báo cáo tồn kho theo giá vốn/giá bán, cảnh báo sắp hết, tìm kiếm, nhập/xuất CSV (mở bằng Excel), sao lưu toàn bộ JSON, nhật ký thao tác.

## Deploy thủ công lên Vercel + Neon

> Lưu ý chi phí: gói Vercel **Hobby chỉ cho mục đích phi thương mại**. Shop dùng thật cần gói **Pro (~20 USD/tháng)**.
> Neon có gói Free (100 CU-hours, 1GB) đủ giai đoạn đầu; khôi phục dữ liệu gói Free chỉ 6 giờ nên hãy xuất sao lưu JSON mỗi tuần trong mục **Dữ liệu**.

1. Đẩy code này lên một repo GitHub (private).
2. Vào [vercel.com](https://vercel.com) → **Add New → Project** → import repo trên. Framework preset: Next.js (tự nhận).
3. Trong project Vercel, vào tab **Storage / Marketplace** → chọn **Neon** (Postgres) → tạo database và gắn vào project.
   Vercel sẽ tự thêm biến `DATABASE_URL` (lưu ý: "Vercel Postgres" cũ đã ngừng, nay dùng Neon qua Marketplace).
4. Vào **Settings → Environment Variables**, thêm:
   - `AUTH_SECRET`: chuỗi bí mật dài ngẫu nhiên (ví dụ tạo bằng trình quản lý mật khẩu).
   - `SEED_OWNER_NAME`, `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD`: tài khoản chủ shop đầu tiên.
   - (`DATABASE_URL` đã có từ bước 3; nếu tạo Neon trực tiếp tại neon.tech thì tự dán chuỗi kết nối vào đây.)
5. Chạy migration + seed một lần từ máy của bạn (cần Node.js 20+):
   ```bash
   git clone <repo> && cd <repo>
   npm install
   # tạo file .env với DATABASE_URL (copy từ Vercel/Neon), AUTH_SECRET, SEED_*
   npm run db:migrate
   npm run db:seed          # tạo chủ shop + dữ liệu mẫu; SEED_SAMPLE=0 nếu không muốn dữ liệu mẫu
   ```
6. Quay lại Vercel bấm **Deploy**. Mở domain được cấp, đăng nhập bằng tài khoản chủ shop, **đổi mật khẩu ngay** trong mục Tài khoản.
7. Nhập danh mục thật: mục Danh mục, hoặc nhập CSV trong mục Dữ liệu; nhập máy/phụ tùng tồn hiện tại trong mục Kho.

## Chạy thử ở máy local

```bash
npm install
cp .env.example .env   # điền DATABASE_URL của Neon (có thể tạo project Neon free riêng để thử)
npm run db:migrate
npm run db:seed
npm run dev            # http://localhost:3000
```

## Lệnh thường dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy thử local |
| `npm run build` | Build production (không cần DATABASE_URL) |
| `npm run typecheck` | Kiểm tra TypeScript |
| `npm run db:generate` | Sinh migration mới khi sửa `src/db/schema.ts` |
| `npm run db:migrate` | Áp migration lên database |
| `npm run db:seed` | Tạo chủ shop + dữ liệu mẫu (chạy lại không nhân bản) |

## Quy tắc dữ liệu quan trọng

- Không bán trùng một máy: máy đã bán không bán lại được (máy cũ thu mua thì nhập lại thành máy mới).
- Bảo hành tính từ ngày giao máy, theo số tháng của model.
- Phụ tùng sửa chỉ trừ kho khi bấm "Xác nhận dùng".
- Giá vốn máy theo từng chiếc; phụ tùng theo bình quân di động.
- Mọi biến động kho ghi dòng mới trong `stock_moves`, không sửa/xóa lịch sử.
