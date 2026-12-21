const { version: APP_VERSION } = require("./package.json");

const APP_CHANGELOGS = new Map([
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
