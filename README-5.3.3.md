# RE:SEARCH 5.3.3

Bản cập nhật dựa trên gói 5.3.2. Giữ Bảng tin, Cộng đồng và các quyền Quản trị của 5.3.2.

## Chạy bằng Node.js 24 trở lên

Trong thư mục đã giải nén, chạy `HOST=127.0.0.1 npm start` rồi mở http://127.0.0.1:3000 và đăng ký tài khoản thử. Không cần tải thư viện máy chủ. Một số thành phần có sẵn của 5.3.2, gồm trình soạn thảo Quill và trình đọc PDF, tải thư viện từ CDN.

Máy chủ tạo SQLite mới trong data nếu chưa có. Dùng RESEARCH_DB_DIR để trỏ tới **bản sao** cơ sở dữ liệu 5.3.2 khi cần thử nâng cấp. Máy chủ tự tạo bảng, chỉ mục, trigger và thêm cột items_tracked, early_mythic. Gói này không chứa cơ sở dữ liệu hay tài khoản thử.

## Danh hiệu

Trang cá nhân → Thành tựu → Xem danh hiệu. Chọn Đeo ngay để thay danh hiệu trên Namecard. Gỡ xuống sẽ trở về danh hiệu chuỗi. Người dùng vẫn có thể chọn hoặc ẩn danh hiệu trong trình sửa Namecard. Quản trị vẫn nằm dưới Thành tựu đối với Admin và TA.

- Trên Namecard, danh hiệu cao bằng vai trò và ID. Danh hiệu giới hạn và bí mật có minh họa ngay từ cấp 1. Các loại còn lại chỉ có khung và chữ ở cấp 1. Từ cấp 2, mọi độ hiếm đều có biểu tượng, nền minh họa và dấu cấp theo Studio V3.
- 90 danh hiệu, 372 mốc. Mỗi viên đá biểu thị một mốc. Danh hiệu bí mật ẩn tên, điều kiện và ngưỡng đến khi mở. Chỉ Cực phẩm cấp 5 chuyển động. Hiếm tại hai mốc cuối sáng nhẹ cố định. Các mốc khác tĩnh.
- Máy chủ đối chiếu khi mở trang cá nhân, sau thao tác có thay đổi dữ liệu và định kỳ khi cửa sổ đang hoạt động. Cấp cao nhất đã ghi nhận được giữ lại. Chỉ số hiện trạng thay đổi trước lần đối chiếu có thể không được ghi nhận.
- Thời gian đọc sách, tài liệu và lượt đọc theo ngày bắt đầu ghi từ 5.3.3. Chỉ ghi mã sách hoặc mã tài liệu, trang và thời gian, không tải nội dung sách. Trình duyệt gửi tín hiệu mỗi 20 giây khi cửa sổ đang được xem. Đây là ước tính, không xác minh được người dùng đã thực sự đọc. Khi mở hai trang, thời gian được chia đôi. Đọc hết cần ghi nhận đủ mọi trang.
- DH29 và DH30 chỉ xét lượt tính điểm bắt đầu từ bản này do trước đây thiếu nhật ký dùng đồng hồ cát. DH57 tính các phòng còn tồn tại khi cập nhật và phòng mới tạo. DH66 suy ra các lần trước bảo chứng từ lịch sử rương cũ và ghi trực tiếp cho lượt mới.
- Xếp hạng tuần chỉ tính tuần đã kết thúc theo giờ Việt Nam. Xếp hạng được dựng lại từ dữ liệu còn lưu. DH83 chờ cờ tổng kết AS1. DH39 và DH56 đã có năm mốc.
- Ảnh nền và khung trong public/assets/titles. Tên danh hiệu là văn bản do ứng dụng hiển thị. Dữ liệu điều kiện trong achievements.json và logic đo trong achievements.cjs.

## Kiểm thử

Chạy `npm run check`, `npm run test:trial`, `node tests/chest-reveal.cjs`. Dùng `node scripts/build-vercel.mjs` để dựng tệp tĩnh cục bộ. Việc dựng tệp không phát hành ứng dụng.

## Phần thưởng thành tựu

Mỗi mốc nhận một viên đá theo phẩm chất và một khoản XP cố định. Các mốc Thường, Phổ thông, Hiếm, Siêu hiếm và Cực phẩm nhận lần lượt 25, 50, 100, 200 và 500 XP. Phần thưởng này nằm ngoài hạn mức XP tuần và không nhân đôi. Số đá tính cả những mốc đã vượt qua, không tiêu hao khi thay danh hiệu.

Khi khởi động lần đầu với bản này, máy chủ cộng bù cho mọi mốc đã được ghi nhận trong achievement_levels trên tất cả tài khoản. Giao dịch SQLite lưu từng phần thưởng, thông báo chờ và dấu hoàn tất. Khóa duy nhất theo tài khoản, mã danh hiệu và cấp ngăn cộng hai lần. Nên kiểm thử trên bản sao dữ liệu trước khi nâng cấp.

Banner gộp các mốc nhận cùng lúc, có nút đóng và tự ẩn sau khoảng 6 giây. Thông báo cộng bù hiển thị khi tài khoản đồng bộ. Lịch sử XP lưu riêng từng mốc.

Trang cá nhân và hộp thoại Thành tựu đều thống kê đủ năm loại đá. Dưới mỗi khung chỉ hiện đá của từng mốc đã nhận, tối đa 5 viên. Mốc chưa đạt trên thanh tiến trình hiện vòng tròn rỗng.
