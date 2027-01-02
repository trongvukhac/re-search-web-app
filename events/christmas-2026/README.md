# Sự kiện Giáng sinh 2026 (Cây thông 3D)

Toàn bộ mã nguồn chính của sự kiện Giáng sinh 2026 đã được tách khỏi các tệp lõi (`server.js`, `app.js`, `styles.css`) để:
- Giữ mã nguồn lõi gọn nhẹ, tránh nhầm lẫn khi bảo trì hoặc nâng cấp.
- Giảm đáng kể dung lượng JS/CSS người dùng phải tải hằng ngày.
- Giữ nguyên **Quả cầu Noel 2026** (`noel_2026_globe`) trong Thư viện cá nhân hoạt động bình thường.
- Dễ dàng nhân bản và nâng cấp cho các mùa sự kiện Giáng sinh tiếp theo.

## Cấu trúc tệp

1. **`events/christmas-2026/server.cjs`**
   - Chứa toàn bộ logic backend cho cây thông 3D: cấu hình khung Polaroid, mẫu thiệp, hộp quà, phụ kiện, xếp hạng lượt thích, lưu/xóa ảnh trang trí và các route `/api/christmas-tree*`.
   - Cung cấp lại `decodeTreeImageDataUrl` / `isValidTreeImageMagic` cho chức năng tải ảnh bìa cá nhân trong `server.js`.
   - Được gọi qua `handleChristmas2026Routes(ctx)`.

2. **`public/assets/events/christmas-2026/client.js`**
   - Chứa toàn bộ mã frontend: hiệu ứng tuyết rơi, dây đèn header, nhạc nền Giáng sinh, studio trang trí cây thông 3D, `buildChristmasTreeGeometry`, `fetchChristmasTreeData`.
   - **Không** được nạp khi vào trang chính hằng ngày. Thay vào đó, `public/assets/snowglobe.js` sẽ **lazy-load** tệp này khi người dùng mở **Quả cầu Noel 2026**.
   - Khi `isChristmas2026Season()` là `false`, `initChristmasSeasonEffects()` sẽ không chạy (không gắn listener `pointermove`/`pointerdown` hay `setInterval` nền).

3. **`public/assets/events/christmas-2026/styles.css`**
   - Chứa toàn bộ CSS sân khấu cây thông 3D (`#christmasTreePage`, studio thiết kế thiệp/Polaroid, modal xác nhận và xem chi tiết, responsive mobile).

## Lưu trữ dữ liệu

- Bảng SQLite `christmas_tree_ornaments` và `christmas_tree_likes` vẫn được giữ trong `server.js` để **Quả cầu Noel 2026** hiển thị đủ kỷ niệm của người dùng.
- Các ảnh `/api/christmas-tree/photos/*` vẫn được phục vụ chỉ đọc qua `GET` và được cache bất biến trên Cloudflare Edge (`cloudflare-pages/_worker.js`).

## Cách bê lại / nâng cấp cho mùa Giáng sinh sau

1. Nhân bản thư mục thành `events/christmas-2027/` và `public/assets/events/christmas-2027/`.
2. Cập nhật mốc thời gian `CHRISTMAS_2026_*` trong `server.js`, `app.js` và `REVEAL_AT` trong `server.cjs` sang năm mới (hoặc dùng hàm `isChristmas2027Window()`).
3. Nếu muốn mở lại trang sự kiện đầy đủ, nạp thêm `<link rel="stylesheet" href="/public/assets/events/christmas-2027/styles.css">` và `<script src="/public/assets/events/christmas-2027/client.js" defer></script>` (chỉ trong thời gian sự kiện), đồng thời gắn lại nhánh giao diện từ nhánh git `event/christmas-2026`.
4. Nếu dùng bảng dữ liệu mới, đổi tên bảng trong `server.cjs` để không ghi đè kỷ niệm **Quả cầu Noel 2026**.
