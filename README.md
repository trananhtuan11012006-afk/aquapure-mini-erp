# AquaPure Việt Nam — Hệ thống Web Mini-ERP (Kế toán Quản trị EM 4736)

Ứng dụng web độc lập (chạy trực tiếp trên trình duyệt, không cần cài Node.js hay server phức tạp), lưu dữ liệu cục bộ trên trình duyệt (`localStorage`) và hỗ trợ **Xuất / Nạp bộ dữ liệu JSON**.

## Cách mở Web
- **Cách 1 (Nhanh nhất):** Nháy đúp chuột mở trực tiếp file `index.html` bằng Chrome hoặc Microsoft Edge.
- **Cách 2 (Chạy máy chủ cục bộ):** Chạy lệnh PowerShell `.\server.ps1` rồi truy cập `http://localhost:8765/`.

## Cấu trúc thư mục
- `index.html`, `styles.css` — Giao diện chính tiếng Việt
- `js/store.js` — Kho dữ liệu cục bộ (theo đúng đặc tả Zero-Waste)
- `js/accountingEngine.js` — Bộ máy tính toán KTQT (`#BCTC` và `#1–#8`)
- `js/charts.js` — Biểu đồ SVG thuần chạy offline
- `js/views/` — Các màn hình Dữ liệu nền, 5 Cổng phòng ban, Trung tâm Chốt kỳ, và Không gian Ban Giám đốc
- `js/app.js` — Điều hướng, phân quyền chuyển vai trò, xuất/nạp JSON
