# SAFCO Meal Shipping — Hệ thống Đặt Cơm, Điều Phối Đa Chi Nhánh & Phân Quyền RBAC

Website đặt cơm trực tuyến và quản lý chuỗi bếp – giao nhận suất ăn của **SAFCO Fine Foods**, phối màu theo nhận diện xanh lá của logo SAFCO (`#115D3F` Deep Forest Green & `#72AC48` Fresh Leaf Green).

## Kiến trúc công nghệ

- **Frontend:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS (`apps/web`)
- **Backend:** NestJS 10 + TypeScript (`apps/api`)
- **Database:** PostgreSQL 16 + Prisma ORM (`apps/api/prisma`) — gồm đủ 4 nhóm bảng:
  1. *Người dùng & Phân quyền:* `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `branches`
  2. *Đặt hàng:* `customers`, `addresses`, `categories`, `products`, `promotions`, `orders`, `order_items`, `payments`, `deliveries`, `order_status_history`
  3. *Quản lý bếp & kho:* `ingredients`, `recipes`, `recipe_items`, `inventory`, `inventory_transactions`, `suppliers`, `purchase_orders`, `purchase_order_items`
  4. *Báo cáo & Kiểm soát:* `expenses`, `revenue_records`, `audit_logs`, `refunds`
- **Cache, Rate Limit & Distributed Lock:** Redis 7 (`ioredis`)
- **Load Testing:** k6 & Apache JMeter (`load-tests/`)

## Hệ thống 6 vai trò phân quyền & Màn hình tương ứng

| Vai trò | Email Demo (Pass: `Safco@2026`) | Cổng truy cập & Quyền hạn |
|---|---|---|
| **1. SUPER_ADMIN (Giám đốc)** | `giamdoc@safco.vn` | `/admin/executive`, `/admin/*`: Doanh thu, COGS, Chi phí, LN Gộp/Ròng, AOV, Tỷ lệ hủy, So sánh chi nhánh, Quản lý Chi nhánh, Nhân viên & Ma trận Phân quyền, Audit Log, Bộ lọc 7 mốc thời gian |
| **2. ADMIN (Quản lý chi nhánh)** | `admin@safco.vn` | `/admin`, `/admin/orders`, `/admin/foods`, `/admin/customers`, `/admin/shippers`, `/admin/staff`: Chỉ xem & quản lý dữ liệu thuộc chi nhánh mình phụ trách |
| **3. ACCOUNTANT (Kế toán)** | `ketoan@safco.vn` | `/accountant`: Doanh thu, giá vốn, chi phí vận hành, đối soát thanh toán, hoàn tiền, công nợ COD & NCC, xuất báo cáo CSV |
| **4. KITCHEN_STAFF (Nhân viên bếp)** | `bep@safco.vn` | `/kitchen`: Tổng đơn ngày, suất ăn cần làm, gom nhóm món & BOM nguyên liệu, chuyển trạng thái chế biến, xem tổng doanh thu ngày (nếu được cấp quyền). **Chặn tuyệt đối giá vốn & lợi nhuận** |
| **5. SHIPPER (Giao hàng)** | `shipper1@safco.vn` | `/shipper`, `/shipper/orders/[id]`, `/shipper/history`: Xem đơn được giao, nhận dạng phương tiện (Hiệu xe, Màu xe, Biển số xe), cập nhật giao hàng |
| **6. CUSTOMER (Khách hàng)** | `khachhang@safco.vn` | `/`, `/menu`, `/menu/[slug]`, `/cart`, `/checkout`, `/orders`, `/orders/[id]`, `/profile`: Đặt cơm theo chi nhánh, mã khuyến mãi, modal xác nhận hủy đơn lần cuối, xem thông tin xe Shipper |

## Hướng dẫn chạy dự án

```bash
npm install
docker compose up -d
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```
