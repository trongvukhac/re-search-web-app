# RE:SEARCH · Hướng dẫn cập nhật sau bản 5.3.4

## Đồng bộ trước khi sửa

- Đọc `git status -sb`, fetch origin và so sánh HEAD với `origin/main`. Nếu có thay đổi từ phiên khác, giữ lại và ghép trên nền mới nhất. Khi cần, dùng worktree riêng. Tránh ghi đè bằng ZIP hoặc thư mục 5.3.2/5.3.3.
- Lần sửa hiệu năng trên nền `8fc7920` có build `47c3851cf3`. Đây là mốc đối chiếu lịch sử. Build hiện hành có thể mới hơn. Tính lại bằng `node -p "require('./scripts/app-build.cjs').computeAppBuildId(true)"`.
- Giữ nguyên cấu hình bảo trì cho tới khi chủ dự án yêu cầu thay đổi. Khi bảo trì, khách nhận 503 ở API. Không suy diễn tốc độ database từ thời gian phản hồi 503.

## Giữ luồng khởi động

- Khởi tạo biến của bảng xếp hạng mini trước lần gọi renderHome đầu tiên. Khi mở Bảng tin, hydrateServer phụ trách tải lần đầu. Tránh gọi trùng trong go.
- Cho từng khu vực tự hiển thị khi dữ liệu về. Kiểm tra bằng cách giữ phản hồi leaderboard, xác nhận bài viết và cộng đồng vẫn xuất hiện. Chỉ chia sẻ GET đang chạy khi cùng phiên, cùng tham số. Xoá tham chiếu sau request, khi ghi hoặc đổi tài khoản.
- Tải dữ liệu đã lưu và số liệu quản trị khi vào Tài khoản. Giữ nguyên chức năng Thành tựu, Danh hiệu, XP, giao diện desktop và mobile.
- Chạy `npm run check`, `npm run test:trial` và `node tests/startup.cjs` từ gốc repo. Bài kiểm tra cuối dùng Puppeteer, cổng 31948, dữ liệu thử tạm và cần tải thư viện giao diện từ CDN. Không dùng database thật.

## Phát hành khi được yêu cầu

- Chỉ commit các tệp thuộc thay đổi. Push main kích hoạt GitHub Actions cho Fly.io. Kiểm tra trạng thái Fly và mã băm tệp trước khi quyết định có cần deploy thủ công.
- Cloudflare Pages thuộc dự án `re-search-pilot`, nhánh production `main`. Build tại một thư mục mới từ `git archive <commit>` để tránh lẫn file local. Chạy `node scripts/build-vercel.mjs` rồi `cp cloudflare-pages/_worker.js .vercel/output/static/_worker.js`. Chỉ triển khai nội dung `.vercel/output/static`. Phải có Worker để chuyển tiếp API và giữ trang bảo trì. Không đưa database, secret, thư mục thử hay bản dự phòng vào gói phát hành.
- Đối chiếu web-build.json, mã băm app.js trên research.id.vn, build Fly.io và trạng thái bảo trì sau deploy. Khi phiên đăng nhập hợp lệ có sẵn, kiểm tra thêm phiên thực trên web.

## Quy tắc giao diện và câu chữ

- Mỗi nút chức năng chỉ ghi **1 mục duy nhất**, không gộp hai chức năng vào cùng một nhãn nút (ví dụ: dùng `Trang trí`, không dùng `Trang trí & Nền`). Nếu trong cùng một nút cần hai phần thì tách thành hai tab rạch ròi bên trong; nếu cơ chế khác nhau thì tách thành hai nút riêng.
- Kiểu chữ tiêu đề và nút: chỉ dùng **Viết hoa chữ đầu** (sentence case) hoặc **VIẾT HOA TOÀN BỘ**. Không viết kiểu `Viết Hoa Từng Chữ` trừ tên riêng hoặc tên đặc biệt.
- Giữ giao diện tối giản: không đặt đoạn giải thích hoặc hướng dẫn dài dòng trực tiếp trên màn hình chính. Khi có nhiều tính năng cần giải thích, đưa toàn bộ hướng dẫn vào một tab/hộp thoại `Hướng dẫn` riêng.
- Nghiêm cấm viết text gồm 2 vế riêng biệt trên cùng một dòng ngăn cách bằng dấu en-dash (`–`) hoặc dấu chấm giữa (`·`) (ví dụ: dùng `Mở thưởng`, không dùng `Mở thưởng · Hộp mù` hay `Mở thưởng – Sự kiện`). Chỉ giữ một ý ngắn gọn, hoặc tách thành hai phần tử/dòng riêng nếu thật sự cần hiển thị cả hai.
