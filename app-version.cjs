const { version: APP_VERSION } = require("./package.json");

const APP_CHANGELOGS = new Map([
  ["5.5.4", [
    "Nội dung chính trong phiên bản 5.5.4",
    "",
    "Tiêu điểm chính",
    "- Tối ưu hiệu năng và lưu lượng máy chủ: bổ sung bộ nhớ đệm biên Cloudflare cho ảnh bìa cá nhân, ảnh xem trước và kiểm tra truy cập khách, đồng thời giảm tần suất tải nền từ các tab ẩn hoặc nhàn rỗi.",
    "- Tách riêng toàn bộ mã nguồn sự kiện Giáng sinh 2026 (Cây thông 3D) thành mô-đun độc lập, giảm hơn 260 KB JS/CSS người dùng tải hằng ngày và tự động nạp theo nhu cầu khi xem Quả cầu Noel 2026 trong Thư viện cá nhân.",
    "- Giữ hiển thị các trang trí Giáng sinh (khung, ảnh bìa và nền Phòng tự học) dưới dạng sự kiện hạn giờ theo đúng thời hạn còn lại của từng tài khoản.",
    "",
    "Cải thiện trải nghiệm",
    "- Cập nhật ảnh xem trước khi chia sẻ liên kết RE:SEARCH sang ảnh bìa giới thiệu nền tảng thay vì logo vuông.",
    "",
    "RE:SEARCH không ngừng cải tiến nhằm mang đến trải nghiệm học tập thuận tiện, trực quan và kết nối hơn cho sinh viên. Mỗi bản cập nhật đều hướng đến việc hoàn thiện nền tảng, bổ sung tính năng mới và nâng cao trải nghiệm sử dụng trong quá trình học tập, nghiên cứu."
  ].join("\n")],
  ["5.5.3", [
    "Nội dung chính trong phiên bản 5.5.3",
    "",
    "Tiêu điểm chính",
    "- Đại tu Đấu trường với bảng thống kê mới, xem lại bài làm sau khi kết thúc pha, luyện tập lại các tuần đã kết thúc bất cứ lúc nào, hiệu ứng đóng băng thời gian khi dùng đồng hồ cát và âm thanh đồng hồ tíc tắc 15 giây cuối.",
    "- Cập nhật cơ chế tính điểm và phần thưởng Đấu trường: trả lời sai nhận tối đa 1/2 điểm thời gian, sửa bằng áo choàng nhận tối đa 3/4 điểm thời gian (làm tròn), chuyển thưởng pha và thưởng tuần sang RP cùng chìa khóa, vé thường và vé độc bản, đồng thời quy đổi vật phẩm trùng hoàn toàn sang RP.",
    "- Hoàn thiện Cộng đồng và Thông báo: bổ sung bộ lọc Chưa đọc và Sổ tay, nút Đọc tất cả, công cụ quản trị cộng đồng (ảnh đại diện, chủ đề, ghim tối đa 3 bài, chặn thành viên, chuyển quyền sở hữu, hủy giải thể) và hiển thị đầy đủ trên điện thoại.",
    "",
    "Cải thiện trải nghiệm",
    "- Tăng cường bảo mật và độ ổn định cho Trang cá nhân, Phòng tự học và Sổ tay: kiểm soát ảnh bìa, thu hồi phiên khác khi đổi mật khẩu, khóa phòng tự học có mã PIN, giữ hiện diện khi hoàn tất phiên học và chống bấm đúp khi đổi thưởng.",
    "- Tối ưu hiệu năng máy chủ Đấu trường bằng cơ chế gửi từng câu hỏi theo phiên, đồng bộ trạng thái theo sự kiện và bộ nhớ đệm bảng xếp hạng ngắn hạn.",
    "",
    "RE:SEARCH không ngừng cải tiến nhằm mang đến trải nghiệm học tập thuận tiện, trực quan và kết nối hơn cho sinh viên. Mỗi bản cập nhật đều hướng đến việc hoàn thiện nền tảng, bổ sung tính năng mới và nâng cao trải nghiệm sử dụng trong quá trình học tập, nghiên cứu."
  ].join("\n")],
  ["5.5.2", [
    "Nội dung chính trong phiên bản 5.5.2",
    "",
    "Tiêu điểm chính",
    "- Bổ sung cấp độ Máy siêu khó trong chế độ Chơi với máy cho cả Xếp gạch và 2048 với thuật toán tính nước đi tối ưu, tốc độ cao và chủ động dùng kỹ năng phòng thủ lẫn phá bàn.",
    "- Nâng cấp hệ thống âm thanh đấu trường trò chơi: nhạc nền sảnh và nhạc nền trong trận chuyển mượt theo diễn biến cao trào cuối trận, bổ sung hiệu ứng đồng hồ tăng tốc 15 giây cuối và bộ âm thanh kỹ năng riêng biệt có tự động giảm nền nhạc khi kích hoạt vật phẩm.",
    "- Thay thế kỹ năng Sương mù bằng Đóng băng toàn bộ bàn đối thủ trong 3 giây (75 năng lượng) và đổi tên kỹ năng khóa 2 ô thành Khóa ô (45 năng lượng).",
    "- Bổ sung màn hình Ghép đấu thành công có đếm ngược, mẹo chiến thuật xoay mỗi 10 giây khi tìm trận, màn hình Sẵn sàng và Bắt đầu đầu trận, cùng màn hình Kết thúc trò chơi chờ dứt nhạc trước khi mở bảng kết quả.",
    "",
    "Cải thiện trải nghiệm",
    "- Sửa lỗi modal Hướng dẫn trong đấu trường trò chơi bị kẹt không đóng được bằng thanh tiêu đề ghim cố định, nút Đã hiểu và bấm nền ngoài để đóng.",
    "- Tối giản thanh vật phẩm trên điện thoại thành một hàng 6 biểu tượng gọn gàng, không cần cuộn trang để bấm kỹ năng.",
    "- Trên máy tính ở chế độ đối kháng (PvP, PvE và Chơi với bạn), tách rõ kỹ năng Cá nhân ở cột trái và kỹ năng Đối thủ ở cột phải.",
    "",
    "RE:SEARCH không ngừng cải tiến nhằm mang đến trải nghiệm học tập thuận tiện, trực quan và kết nối hơn cho sinh viên. Mỗi bản cập nhật đều hướng đến việc hoàn thiện nền tảng, bổ sung tính năng mới và nâng cao trải nghiệm sử dụng trong quá trình học tập, nghiên cứu."
  ].join("\n")],
  ["5.5.1", [
    "Nội dung chính trong phiên bản 5.5.1",
    "",
    "Tiêu điểm chính",
    "- Ra mắt đấu trường trò chơi mới cho Xếp gạch và 2048 ngay trong ứng dụng với 4 chế độ chơi: Đấu ngẫu nhiên, Chơi với bạn bằng mã phòng, Chơi với máy (3 mức độ) và Chơi đơn; hỗ trợ thể thức Sinh tồn và Tính điểm (2 phút hoặc 3 phút), đồng bộ tên, avatar, khung viền và kỷ lục trực tiếp từ tài khoản RE:SEARCH.",
    "- Mở rộng trải nghiệm thi đấu hai bàn trực tiếp trên máy tính và tính năng bấm vào bàn thu nhỏ để xem toàn bộ bàn đối thủ trên điện thoại.",
    "- Bổ sung bộ 6 kỹ năng chiến thuật nạp năng lượng trong trận gồm kỹ năng cá nhân (Quay lại, Đổi gạch, Búa phá, Khiên chắn có phản chặn hoàn hảo) và kỹ năng phá hoại nhắm ô trực tiếp (Đóng băng, Sương mù, Phá bàn), kèm thanh Fever x2 điểm và hiệu ứng âm thanh mới.",
    "",
    "Cải thiện trải nghiệm",
    "- Nâng cấp hiệu ứng chúc mừng lên cấp toàn màn hình sử dụng huy hiệu và thanh cấp độ hiện hành, chỉ hiển thị khi người dùng đang rảnh.",
    "- Bổ sung hiệu ứng hoàn thành bàn chơi trước khi chuyển sang màn hình kết quả và nút Chia sẻ kết quả cho các trò chơi.",
    "- Hoàn thiện giao diện Cửa hàng trên điện thoại: cố định khu vực phiếu giảm giá, tạm tính và nút Thanh toán ở cuối màn hình; di chuyển Giỏ hàng và Kho vật phẩm lên thanh trên cùng và ẩn nút menu nổi tránh che khuất.",
    "- Bổ sung thông báo nhận RP đỏ dạng popup tức thì và đồng bộ vào mục thông báo hệ thống khi nhận thưởng Thẻ hội viên; tinh gọn nút hỗ trợ sau chuyển khoản QR thành nút Chưa nhận được.",
    "- Cập nhật màn hình yêu cầu đăng nhập kèm hình minh họa mèo đen khi khách truy cập Sổ tay khám phá hoặc Thư viện cá nhân; chuẩn hóa bước hướng dẫn chọn chủ đề trên điện thoại.",
    "",
    "RE:SEARCH không ngừng cải tiến nhằm mang đến trải nghiệm học tập thuận tiện, trực quan và kết nối hơn cho sinh viên. Mỗi bản cập nhật đều hướng đến việc hoàn thiện nền tảng, bổ sung tính năng mới và nâng cao trải nghiệm sử dụng trong quá trình học tập, nghiên cứu."
  ].join("\n")],
  ["5.5.0", [
    "Nội dung chính trong phiên bản 5.5.0",
    "",
    "Tiêu điểm chính",
    "- Ra mắt Cửa hàng RE:SEARCH với kệ giảm giá hằng ngày, phiếu giảm giá RP vàng, khu trang trí Thẻ tên, Phòng học, Thư viện, quy đổi vé/chìa khóa và Thẻ thành viên.",
    "- Ra mắt Rương báu giới hạn xoay tua theo chu kỳ 40 ngày với bộ trang trí mới Lưu thuỷ lấp lánh (viền avatar, khung thẻ tên, ảnh bìa thẻ tên, hình nền phòng tự học).",
    "- Ra mắt Hộp mù thú cưng gồm dòng thường và dòng giới hạn theo kỳ, đi kèm Bộ sưu tập và trưng bày thú cưng trên Kệ sách cá nhân.",
    "- Ra mắt hệ thống Cộng sự, Hòm thư nhận quà và chia sẻ Thẻ tên kèm mã QR: theo dõi hai chiều thành cộng sự, tặng 5 RP vàng mỗi ngày và mời cộng sự nhận thưởng theo mốc.",
    "- Ra mắt Trò chơi luyện não hằng ngày ngay trong Sổ tay khám phá (Sudoku, Tango, Queens, Lines).",
    "- Ra mắt Hướng dẫn Tân binh 10 chặng tương tác trực tiếp trên giao diện, thay thế hoàn toàn nhiệm vụ 9 bước cũ.",
    "",
    "Sự kiện và mở thưởng",
    "- Rương báu giới hạn Lưu thuỷ lấp lánh mở từ 31/12/2026 đến 08/02/2027 với bộ banner mới tại Trang chủ, Sổ tay khám phá và trang Mở thưởng.",
    "- Hộp mù giới hạn Mùi may mắn mở theo chu kỳ 40 ngày bắt đầu từ 07/01/2027.",
    "- Bổ sung vé hộp thường vào Quà tặng Tân binh 7 ngày và quà chặng 10 của Hướng dẫn Tân binh.",
    "",
    "Cải thiện so với phiên bản 5.4.0",
    "- Nâng cấp Kệ sách cá nhân 3D và trình đọc sách với nhiều tuỳ chọn gỗ, dải trang trí, chậu cây, vật để bàn và bookmark.",
    "- Thêm hộp thoại xác nhận khi đổi thưởng trong Rương báu, thanh toán trên Cửa hàng, dùng RP vàng bù khi thiếu chìa khóa hoặc vé quay, và hủy theo dõi (phân biệt theo dõi một chiều và hủy theo dõi cộng sự); tách riêng nút Đổi tên gợi nhớ và Hủy theo dõi.",
    "- Cố định thanh đăng bài trang chủ trên một dòng ở giao diện di động ngay cả khi câu gợi ý dài.",
    "- Tăng cường bảo vệ ảnh bìa giới hạn và mốc chuỗi trước hành vi tải lên lại.",
    "- Làm mới giao diện Nhật ký phiên bản rộng rãi hơn, phân mục rõ ràng và cho phép chọn xem lại các phiên bản trước.",
    "",
    "RE:SEARCH không ngừng cải tiến nhằm mang đến trải nghiệm học tập thuận tiện, trực quan và kết nối hơn cho sinh viên. Mỗi bản cập nhật đều hướng đến việc hoàn thiện nền tảng, bổ sung tính năng mới và nâng cao trải nghiệm sử dụng trong quá trình học tập, nghiên cứu."
  ].join("\n")],
  ["5.4.0", [
    "Bảng tin nâng cấp thanh đăng bài kiểu Facebook với câu gợi ý theo khung giờ, nút Tài liệu và Sự kiện cây thông; bổ sung nút Quay lại đầu trang từ đợt bài thứ 2 và tối ưu BXH mini.",
    "Ra mắt trang đăng bài riêng /submit kiểu Reddit 2 cột: chọn cộng đồng qua modal, gắn tối đa 3 chủ đề, lưu bản nháp và xem nội quy cộng đồng trực tiếp.",
    "Làm mới quy trình tạo cộng đồng 4 bước (tách riêng 12 chủ đề cộng đồng có cơ chế duyệt), trình chỉnh màu Hue/Saturation/Hex, thư viện & tải ảnh bìa (Cấp 60+), và trang Mod Tools 3 cột quản lý Thông tin chung, Hướng dẫn cộng đồng, Quyền riêng tư/hiển thị, Nội quy và Thành viên.",
    "Trang cá nhân bổ sung Bộ sưu tập trang trí, sửa lỗi hiển thị Bài đăng của tôi, Bài đăng đã lưu và Kho tài liệu."
  ].join("\n")],
  ["5.3.4", [
    "Ra mắt giao diện mới cho toàn bộ người dùng: Bảng tin 2 cột, Năng động hôm nay dạng đồng hồ checkpoint (25/50/100 và số phiên tự học), BXH mini Top 3 luân phiên mỗi 15 giây.",
    "Cộng đồng nâng cấp theo cấu trúc Reddit: lưới 3 cột, Giới thiệu/Nội quy/Ban điều hành, tùy chỉnh bộ màu trực quan và tải ảnh bìa từ thiết bị (mở khóa ở Cấp 60).",
    "Hiển thị thẻ Danh hiệu, khung và cấp độ tác giả đồng bộ từ Namecard sang danh sách và chi tiết bài đăng."
  ].join("\n")],
  ["5.3.3", "Mở Thành tựu trên trang cá nhân để xem tiến độ và chọn danh hiệu cho Namecard. Mỗi mốc nhận một viên đá và 25–500 XP tùy phẩm chất. Các mốc đã mở được cộng bù một lần."],
  ["5.3.2", "Rương may mắn có diện mạo mới và hiệu ứng mở toàn màn hình. Khi mở ×10, bạn có thể chạm để xem từng món hoặc chọn Bỏ qua để xem tất cả."],
  ["5.3.1", "Ra mắt bảng xếp hạng Nhà khai phá và hiệu ứng đá cấp độ mới. Khi đứt chuỗi, bạn có thể chọn khiên để khôi phục ngay từ thông báo. Khiên Bền Bỉ thuộc độ hiếm Cực phẩm. Sửa lỗi ghi nhận đáp án khi hết giờ với Áo choàng tiên tri. Cải thiện hiển thị điểm thi, cài đặt Phòng tự học, đổi thưởng giới hạn và nhiệm vụ đặc biệt."],
  ["5.3.0", "Ra mắt hệ thống cấp độ, XP, RP và Nhiệm vụ Tân binh. Tài khoản đã có trước bản cập nhật có thể làm nhiệm vụ và tiếp tục sử dụng các tính năng trong hành trình Tân binh. Các quyền và trang trí đang sở hữu chuyển sang hệ thống cấp độ được duy trì thêm 30 ngày. Đạt mốc tương ứng để mở khóa vĩnh viễn."],
  ["5.2.3", "Tối ưu tải âm thanh và giảm chi phí vận hành Fly.io."],
  ["5.2.4", [
    "Namecard có lưới 12 ô tùy chỉnh ngay trên thẻ xem trước. Bạn có thể thêm lịch mini, bài viết đã ghim, gợi ý đọc, lượt Hữu ích, bộ sưu tập và thứ hạng Top 10 theo kỳ.",
    "Lịch năng động trong Sổ tay khám phá có bốn mức màu theo theme chuỗi. Những ngày thắp chuỗi hoặc dùng khiên có dấu nghiêng ở góc."
  ].join("\n\n")]
]);

const FIND_CHANGELOG = `
  SELECT value
  FROM kv_store
  WHERE value <> '' AND (key = ? OR key = ?)
  ORDER BY key = ? DESC
  LIMIT 1
`;

function changelogParameters(version) {
  const versionKey = `app_changelog_${version}`;
  const defaultKey = version === APP_VERSION && !APP_CHANGELOGS.has(version)
    ? "app_changelog"
    : null;
  return [versionKey, defaultKey, versionKey];
}

function changelogText(version, saved) {
  return saved || APP_CHANGELOGS.get(version) || "Nâng cao trải nghiệm người dùng";
}

module.exports = { APP_VERSION, FIND_CHANGELOG, changelogParameters, changelogText };
