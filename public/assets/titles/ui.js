(()=>{
const catalog=[{"id":"DH01","name":"Tiếng nói đầu tiên","type":"Tính năng","area":"Cộng đồng","rule":"Đăng # bài viết.","levels":[1,2,3,5,10],"rarities":["Thông thường","Thông thường","Thông thường","Đặc biệt","Hiếm"]},{"id":"DH02","name":"Ngòi bút xanh","type":"Tính năng","area":"Cộng đồng","rule":"Có # bài nhận từ 3 lượt Hữu ích mỗi bài.","levels":[1,3,7,15,30],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH03","name":"Ngôi sao mới nổi","type":"Tính năng","area":"Cộng đồng","rule":"Nhận # lượt Hữu ích trên cùng một bài viết.","levels":[3,5,15,30,50],"rarities":["Thông thường","Đặc biệt","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH04","name":"Người dẫn chuyện","type":"Tính năng","area":"Cộng đồng","rule":"Có # bài, mỗi bài từ 5 người phản hồi.","levels":[1,5,12],"rarities":["Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH05","name":"Chuyên gia nghiên cứu","type":"Tính năng","area":"Cộng đồng","rule":"Nhận # lượt Hữu ích từ các bài viết.","levels":[5,20,50,100,200],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH06","name":"Chuyên gia phản biện","type":"Tính năng","area":"Phản hồi","rule":"Phản hồi # bài viết của người khác.","levels":[1,5,15],"rarities":["Thông thường","Thông thường","Đặc biệt"]},{"id":"DH07","name":"Kiến không ngủ","type":"Tính năng","area":"Phản hồi","rule":"Có # phản hồi được tác giả đánh dấu Hữu ích.","levels":[1,5,15,30,50],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH08","name":"Nhà ngoại giao","type":"Tính năng","area":"Phản hồi","rule":"Phản hồi bài viết của # tác giả khác nhau.","levels":[5,10,15,30,50],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH09","name":"Chìa khoá vàng","type":"Tính năng","area":"Bảng tin và phản hồi","rule":"Có # bài hoặc phản hồi đạt từ 5 lượt Hữu ích.","levels":[1,3,10,30,50],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH10","name":"Nhanh nhảu","type":"Bí mật","area":"Phản hồi","rule":"Có # phản hồi đầu tiên được tác giả chọn Hữu ích.","levels":[1,5,10,20,30],"rarities":["Thông thường","Đặc biệt","Hiếm","Hiếm","Cao cấp"]},{"id":"DH11","name":"Mọt sách","type":"Tính năng","area":"Kệ sách cá nhân","rule":"Đọc nửa số trang của # cuốn sách, 30 phút/cuốn.","levels":[1,5,10,20,50],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH12","name":"Bách khoa toàn thư","type":"Tính năng","area":"Kệ sách cá nhân","rule":"Đọc hết # cuốn sách khác nhau.","levels":[5,10,15,30,50],"rarities":["Đặc biệt","Hiếm","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH13","name":"Ham học hỏi","type":"Tính năng","area":"Tài liệu","rule":"Đọc tài liệu trong kho tổng cộng # phút.","levels":[30,120,600,1800,5000],"rarities":["Thông thường","Đặc biệt","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH14","name":"Tủ sách muôn màu","type":"Tính năng","area":"Tài liệu","rule":"Lưu tài liệu thuộc # nhóm khác nhau.","levels":[1,2],"rarities":["Thông thường","Đặc biệt"]},{"id":"DH15","name":"Đọc, đọc nữa, đọc mãi","type":"Tính năng","area":"Sổ tay khám phá","rule":"Đọc tài liệu 1 phút/ngày trong # ngày.","levels":[7,14,30,90,180],"rarities":["Thông thường","Đặc biệt","Hiếm","Hiếm","Cao cấp"]},{"id":"DH16","name":"Văn thư lưu trữ","type":"Tính năng","area":"Bảng tin","rule":"Lưu # bài viết khác nhau.","levels":[5,10,15,30,50],"rarities":["Thông thường","Thông thường","Thông thường","Đặc biệt","Đặc biệt"]},{"id":"DH17","name":"Hạt mực tím","type":"Tính năng","area":"Tài liệu","rule":"Bình luận trên # tài liệu khác nhau.","levels":[1,3,8,15,30],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH18","name":"Trích dẫn chuẩn mực","type":"Đóng góp","area":"Bảng tin","rule":"Đăng # bài có đính kèm tài liệu đã duyệt.","levels":[1,3,5,10,20],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH19","name":"Lan toả tri thức","type":"Đóng góp","area":"Tài liệu","rule":"Có # tài liệu, mỗi tài liệu từ 3 người bình luận.","levels":[1,2,3,4,5],"rarities":["Thông thường","Đặc biệt","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH20","name":"Tác giả của năm","type":"Đóng góp","area":"Tài liệu","rule":"Có # người lưu tài liệu bạn chia sẻ.","levels":[25,35,50,70,100],"rarities":["Hiếm","Hiếm","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH21","name":"Nhà biên khảo","type":"Đóng góp","area":"Tài liệu","rule":"Chia sẻ # tài liệu được duyệt.","levels":[1,3,8,15,20],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH22","name":"Tác phẩm kinh điển","type":"Đóng góp","area":"Tài liệu","rule":"Có # tài liệu, mỗi tài liệu từ 5 người lưu.","levels":[1,3,5,7,10],"rarities":["Đặc biệt","Đặc biệt","Hiếm","Hiếm","Cao cấp"]},{"id":"DH23","name":"Sách gối đầu giường","type":"Tính năng","area":"Tài liệu","rule":"Lưu # tài liệu khác nhau.","levels":[5,10,15,30,50],"rarities":["Thông thường","Thông thường","Đặc biệt","Đặc biệt","Hiếm"]},{"id":"DH24","name":"Khách quen","type":"Tính năng","area":"Cộng đồng","rule":"Tham gia # cộng đồng.","levels":[3,5,10,15,30],"rarities":["Thông thường","Thông thường","Đặc biệt","Đặc biệt","Hiếm"]},{"id":"DH25","name":"Nhà sáng lập","type":"Đóng góp","area":"Cộng đồng","rule":"Sáng lập một cộng đồng đang hoạt động.","levels":[1],"rarities":["Hiếm"]},{"id":"DH26","name":"Học giả tiên phong","type":"Đóng góp","area":"Cộng đồng","rule":"Có # thành viên khác trong cộng đồng bạn lập.","levels":[5,15,30,50,100],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH27","name":"Chiến binh tập sự","type":"Tính năng","area":"Arena","rule":"Thi tính điểm Arena trong # tuần.","levels":[1,3,6,10],"rarities":["Thông thường","Thông thường","Đặc biệt","Đặc biệt"]},{"id":"DH28","name":"Kiến thức vững vàng","type":"Tính năng","area":"Arena","rule":"Trả lời đúng # câu khi thi tính điểm.","levels":[10,30,75,150,300],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH29","name":"Mắt diều hâu","type":"Thành tích","area":"Arena","rule":"Thi # lượt không vật phẩm, đúng từ 5 câu/lượt.","levels":[3,5,10,15,20],"rarities":["Thông thường","Đặc biệt","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH30","name":"Không một vết xước","type":"Thành tích","area":"Arena","rule":"Thi đúng mọi câu # lần mà không dùng vật phẩm.","levels":[1,3,5,10,15],"rarities":["Đặc biệt","Hiếm","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH31","name":"Vượt lên chính mình","type":"Thành tích","area":"Arena","rule":"Vượt điểm cùng chặng của tuần trước # lần.","levels":[1,2,3,4,5],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH32","name":"Tinh thông thần tốc","type":"Xếp hạng","area":"Xếp hạng cộng đồng","rule":"Vào top 3 Tinh thông thần tốc trong # tuần.","levels":[1,2,3,4,5],"rarities":["Hiếm","Cao cấp","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH33","name":"Đỉnh cao danh vọng","type":"Xếp hạng","area":"Arena","rule":"Giữ hạng nhất Arena # tuần liên tiếp.","levels":[1,2,3],"rarities":["Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH34","name":"Cú đúp huy chương","type":"Bí mật","area":"Arena","rule":"Dẫn đầu tuần và một chặng trong # tuần.","levels":[1,2,3],"rarities":["Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH35","name":"Gương mặt mới","type":"Tính năng","area":"Nhiệm vụ Tân binh","rule":"Hoàn thành tất cả nhiệm vụ Tân binh.","levels":[1],"rarities":["Thông thường"]},{"id":"DH36","name":"Nhìn tôi này!","type":"Tính năng","area":"Namecard","rule":"Ghim # bài viết lên Namecard.","levels":[1,2],"rarities":["Thông thường","Đặc biệt"]},{"id":"DH37","name":"Lời chào đầu tiên","type":"Tính năng","area":"Namecard","rule":"Thả tim Namecard của # người khác nhau.","levels":[5,10,15,20,30],"rarities":["Thông thường","Thông thường","Thông thường","Đặc biệt","Đặc biệt"]},{"id":"DH38","name":"Tôi là thần tượng!","type":"Tính năng","area":"Namecard","rule":"Nhận tim từ # người trên Namecard.","levels":[5,15,30,60,100],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH39","name":"Nhà sưu tầm","type":"Tính năng","area":"Namecard","rule":"Sở hữu vĩnh viễn # khung giới hạn.","levels":[1,2,3,4,5],"rarities":["Hiếm","Cao cấp","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH40","name":"Đường lên đỉnh vinh quang","type":"Thành tích","area":"Tiến trình","rule":"Nâng tài khoản lên cấp #.","levels":[30,50,60,80,100],"rarities":["Đặc biệt","Hiếm","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH41","name":"Kiến tạo tri thức","type":"Đóng góp","area":"Điểm hoạt động","rule":"Tích lũy # điểm hoạt động.","levels":[100,350,500,1000,5000],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH42","name":"Học, học nữa, học mãi","type":"Bí mật","area":"Sổ tay khám phá","rule":"Đạt trên 150 năng lượng mỗi ngày trong # ngày.","levels":[1,3,7,14,30],"rarities":["Thông thường","Đặc biệt","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH43","name":"Nhân tố bí ẩn","type":"Bí mật","area":"Cộng đồng","rule":"Có # bài ẩn danh nhận từ 3 lượt Hữu ích mỗi bài.","levels":[1,5,10],"rarities":["Thông thường","Đặc biệt","Hiếm"]},{"id":"DH44","name":"Cú đêm","type":"Bí mật","area":"Phòng tự học","rule":"Kết thúc phiên từ 25 phút lúc 20h–5h trong # đêm.","levels":[1,5,15],"rarities":["Thông thường","Đặc biệt","Hiếm"]},{"id":"DH45","name":"Tuyết đầu mùa","type":"Giới hạn","area":"Giáng sinh 2026","rule":"Trang trí cây thông lần đầu trong sự kiện.","levels":[1],"rarities":["Thông thường"]},{"id":"DH46","name":"Thư gửi ông già Noel","type":"Giới hạn","area":"Giáng sinh 2026","rule":"Treo một tấm thiệp lên cây thông sự kiện.","levels":[1],"rarities":["Đặc biệt"]},{"id":"DH47","name":"Khoảnh khắc mùa đông","type":"Giới hạn","area":"Giáng sinh 2026","rule":"Treo một ảnh Polaroid lên cây thông sự kiện.","levels":[1],"rarities":["Hiếm"]},{"id":"DH48","name":"Sao trên đỉnh thông","type":"Giới hạn","area":"Giáng sinh 2026","rule":"Nhận tim từ # người cho đồ trang trí của bạn.","levels":[5,7,10,15],"rarities":["Đặc biệt","Hiếm","Cao cấp","Cao cấp"]},{"id":"DH49","name":"Thảo nguyên kỳ bí","type":"Giới hạn","area":"Đổi quà","rule":"Đổi đủ 3 món trong bộ Thảo nguyên kỳ bí.","levels":[3],"rarities":["Cực phẩm"]},{"id":"DH50","name":"Chinh phục bầu trời","type":"Giới hạn","area":"Arena AS1","rule":"Sở hữu vĩnh viễn 3 món trong bộ Chinh phục bầu trời.","levels":[3],"rarities":["Cực phẩm"]},{"id":"DH51","name":"Cho tôi 25 phút","type":"Tính năng","area":"Phòng tự học","rule":"Hoàn tất # phiên tự học dài ít nhất 25 phút.","levels":[1,5,15,30,60],"rarities":["Thông thường","Thông thường","Thông thường","Đặc biệt","Hiếm"]},{"id":"DH52","name":"Thời gian là vàng bạc","type":"Thành tích","area":"Phòng tự học","rule":"Tích lũy # giờ tự học.","levels":[5,20,50,100,250],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH53","name":"Bền bỉ mỗi ngày","type":"Thành tích","area":"Phòng tự học","rule":"Tự học ít nhất 60 phút mỗi ngày trong # ngày.","levels":[3,10,25,50,100],"rarities":["Thông thường","Đặc biệt","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH54","name":"Bình minh bên bàn học","type":"Bí mật","area":"Phòng tự học","rule":"Kết thúc phiên từ 25 phút lúc 5h–8h trong # sáng.","levels":[1,5,15],"rarities":["Thông thường","Đặc biệt","Hiếm"]},{"id":"DH55","name":"Phong cách","type":"Tính năng","area":"Phòng tự học","rule":"Tải ảnh lên làm hình nền Phòng tự học lần đầu.","levels":[1],"rarities":["Thông thường"]},{"id":"DH56","name":"Phòng học muôn màu","type":"Tính năng","area":"Phòng tự học","rule":"Mở khóa vĩnh viễn # hình nền Phòng tự học.","levels":[1,2,3,4,5],"rarities":["Hiếm","Cao cấp","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH57","name":"Tôi là trưởng nhóm!","type":"Tính năng","area":"Phòng tự học","rule":"Tạo # phòng học nhóm khác nhau.","levels":[1,2,3,4,5],"rarities":["Thông thường","Thông thường","Đặc biệt","Đặc biệt","Hiếm"]},{"id":"DH58","name":"Tràn đầy năng lượng","type":"Thành tích","area":"Sổ tay khám phá","rule":"Đạt từ 100 năng lượng mỗi ngày trong # ngày.","levels":[30,50,100,200,365],"rarities":["Đặc biệt","Hiếm","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH59","name":"Người đọc thầm lặng","type":"Tính năng","area":"Sổ tay khám phá","rule":"Đọc bài đăng 1 phút/ngày trong # ngày.","levels":[1,7,14,30,50],"rarities":["Thông thường","Thông thường","Thông thường","Đặc biệt","Đặc biệt"]},{"id":"DH60","name":"Một giờ trọn vẹn","type":"Tính năng","area":"Sổ tay khám phá","rule":"Hoạt động 60 phút/ngày trong # ngày.","levels":[1,5,20,50,100],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH61","name":"Thép đã tôi thế đấy","type":"Thành tích","area":"Sổ tay khám phá","rule":"Hoàn tất mọi nhiệm vụ ngày của Sổ tay trong # ngày.","levels":[1,3,10,30,50],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH62","name":"Thợ săn tiền thưởng","type":"Thành tích","area":"Sổ tay khám phá","rule":"Hoàn thành # chu kỳ nhiệm vụ đặc biệt.","levels":[1,3,8,15,30],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH63","name":"Đổi vai","type":"Bí mật","area":"Sổ tay khám phá","rule":"Hoàn thành # loại nhiệm vụ đặc biệt khác nhau.","levels":[2,3,4],"rarities":["Đặc biệt","Hiếm","Hiếm"]},{"id":"DH64","name":"Kẻ săn kho báu","type":"Tính năng","area":"Rương kho báu","rule":"Mở tổng cộng # rương.","levels":[10,90,450,1000,5000],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH65","name":"Mười trong một","type":"Tính năng","area":"Rương kho báu","rule":"Dùng chế độ mở 10 rương cùng lúc # lần.","levels":[1,5,9,25,50],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH66","name":"Bàn tay vàng","type":"Thành tích","area":"Rương kho báu","rule":"Trúng Cực phẩm # lần trước mốc 50 của mỗi chu kỳ.","levels":[1,3,5,7,10],"rarities":["Đặc biệt","Hiếm","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH67","name":"Chuyên gia kiểm định","type":"Thành tích","area":"Rương kho báu","rule":"Mở rương trúng vật phẩm Cao cấp # lần.","levels":[10,25,50,70,90],"rarities":["Đặc biệt","Đặc biệt","Hiếm","Hiếm","Cao cấp"]},{"id":"DH68","name":"Hành trang đầy đủ","type":"Tính năng","area":"Rương kho báu","rule":"Nhận # loại vật phẩm Arena từ rương.","levels":[2,3,4,5],"rarities":["Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH69","name":"Tấm khiên hộ mệnh","type":"Tính năng","area":"Kho đồ","rule":"Tích trữ # khiên bảo vệ chuỗi.","levels":[3,4,5,6,8],"rarities":["Thông thường","Đặc biệt","Hiếm","Cao cấp","Cao cấp"]},{"id":"DH70","name":"Vá lại thời gian","type":"Bí mật","area":"Kho đồ","rule":"Dùng khiên khôi phục # ngày đứt chuỗi.","levels":[1,3,7,14,30],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH71","name":"Ba chặng một tuần","type":"Thành tích","area":"Arena","rule":"Thi đủ 3 chặng Arena mỗi tuần trong # tuần.","levels":[1,3,5,7,10],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH72","name":"Chớp lấy thời cơ","type":"Thành tích","area":"Arena","rule":"Nhận điểm thưởng đúng hạn ở # lượt thi.","levels":[6,15,30,45,60],"rarities":["Thông thường","Đặc biệt","Hiếm","Hiếm","Cao cấp"]},{"id":"DH73","name":"Tay đua dẫn đầu","type":"Xếp hạng","area":"Arena","rule":"Giành hạng nhất tại # chặng thi.","levels":[1,3,6,9,15],"rarities":["Đặc biệt","Hiếm","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH74","name":"Ong chăm chỉ","type":"Xếp hạng","area":"Xếp hạng cộng đồng","rule":"Vào top 3 Ong chăm chỉ trong # tuần.","levels":[1,2,3,4,5],"rarities":["Hiếm","Cao cấp","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH75","name":"Người giới thiệu sách","type":"Tính năng","area":"Namecard","rule":"Hiển thị tài liệu đang đọc trên Namecard.","levels":[1],"rarities":["Thông thường"]},{"id":"DH76","name":"Cặp đôi đồng điệu","type":"Bí mật","area":"Namecard","rule":"Thả tim Namecard lẫn nhau với # người.","levels":[1,5,15,25,50],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH77","name":"Đại sứ tri thức","type":"Xếp hạng","area":"Xếp hạng cộng đồng","rule":"Vào top 3 Đại sứ tri thức trong # tuần.","levels":[1,2,3,4,5],"rarities":["Hiếm","Cao cấp","Cao cấp","Cao cấp","Cực phẩm"]},{"id":"DH78","name":"Góp ý đầu tiên","type":"Đóng góp","area":"Đánh giá","rule":"Gửi đánh giá về RE:SEARCH.","levels":[1],"rarities":["Thông thường"]},{"id":"DH79","name":"Người mở đường","type":"Đóng góp","area":"Cộng đồng","rule":"Đăng bài tại # cộng đồng khác nhau.","levels":[1,2,3,4,5],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH80","name":"Bàn tròn","type":"Tính năng","area":"Cộng đồng","rule":"Phản hồi bài của người khác ở # cộng đồng.","levels":[1,2,3,4,5],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH81","name":"Bạn đọc đồng hành","type":"Bí mật","area":"Tài liệu","rule":"Lưu và bình luận trên # tài liệu khác nhau.","levels":[1,3,10,15],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm"]},{"id":"DH82","name":"Dấu ấn mùa đông","type":"Giới hạn","area":"Giáng sinh 2026","rule":"Đăng nhập # ngày trong sự kiện Phép màu mùa đông.","levels":[3],"rarities":["Đặc biệt"]},{"id":"DH83","name":"Chòm sao dẫn lối","type":"Giới hạn","area":"Arena AS1","rule":"Vào top 20 khi kết thúc mùa Arena AS1.","levels":[1],"rarities":["Cao cấp"]},{"id":"DH84","name":"Ngọn lửa nhiệt huyết","type":"Bí mật","area":"Sổ tay khám phá","rule":"Tích năng lượng mỗi ngày trong # tháng trọn vẹn.","levels":[1,2,3],"rarities":["Hiếm","Cao cấp","Cực phẩm"]},{"id":"DH85","name":"Nhanh gọn lẹ","type":"Tính năng","area":"Tiến trình","rule":"Nhận thêm XP từ thẻ nhân đôi trong # ngày.","levels":[1,3,7],"rarities":["Thông thường","Đặc biệt","Hiếm"]},{"id":"DH86","name":"Ngôi sao đang lên","type":"Thành tích","area":"Bảng tin","rule":"Đạt # lượt đọc bài trong 7 ngày liên tiếp.","levels":[50,70,100,150,200],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH87","name":"Mắt nhìn tinh tế","type":"Tính năng","area":"Bảng tin","rule":"Đánh dấu Hữu ích cho nội dung của # tác giả.","levels":[3,10,15,25,50],"rarities":["Thông thường","Thông thường","Thông thường","Đặc biệt","Đặc biệt"]},{"id":"DH88","name":"Kính lúp thần kỳ","type":"Tính năng","area":"Arena","rule":"Dùng kính lúp ở # câu khi thi tính điểm.","levels":[10,20,30,40,50],"rarities":["Thông thường","Đặc biệt","Đặc biệt","Hiếm","Cao cấp"]},{"id":"DH89","name":"Thắp đèn tìm ý","type":"Tính năng","area":"Arena","rule":"Dùng đèn gợi ý ở # câu khi thi tính điểm.","levels":[10,20,30,40,50],"rarities":["Thông thường","Thông thường","Thông thường","Đặc biệt","Hiếm"]},{"id":"DH90","name":"Lội ngược dòng","type":"Thành tích","area":"Arena","rule":"Trả lời đúng # câu sau khi sai ở lần thử đầu.","levels":[1,5,10,15,30],"rarities":["Thông thường","Thông thường","Đặc biệt","Hiếm","Hiếm"]},{"id":"DH91","name":"Lưu thuỷ lấp lánh","type":"Giới hạn","area":"Đổi quà","animated":true,"rule":"Sưu tập đủ 4 vật phẩm Lưu thuỷ lấp lánh","levels":[4],"art":"Ngọc lưu thuỷ và sóng bạc","scope":"Theo sự kiện","rarities":["Cực phẩm"],"effects":["full"]}]
const el=id=>document.getElementById(id),dialog=el('achDialog'),list=el('achList')
const api='/api/me/achievements'
const byId=new Map(catalog.map(t=>[t.id,t]))
let uid,model,pending,art
function markEarned(badge,t,level){
 const earned=t.rarities.slice(0,Math.min(5,level||0))
 if(!earned.length)return badge
 const row=document.createElement('span')
 row.className='rs-title-jewel'
 row.title=earned.map((grade,i)=>'Cấp '+(i+1)+' · '+grade).join('\n')
 row.innerHTML=earned.map(stone).join('')
 badge.append(row)
 return badge
}
function paint(node,entry){
 const t=byId.get(entry.id)
 if(!t)return
 const level=entry.level||1,rarity=t.rarities[level-1],compact=node.classList.contains('has-ach')
 const token=node.paintToken={}
 const label=!entry.level&&t.type==='Bí mật'?'Danh hiệu bí mật':t.name
 node.textContent=label
 if(level===1&&!['Giới hạn','Bí mật'].includes(t.type)){
  const chip=document.createElement('span')
  chip.className='rs-plain'
  chip.dataset.rarity=rarity
  chip.dataset.effect='static'
  chip.dataset.ready='true'
  chip.dataset.id=t.id
  chip.dataset.lv=entry.level
  chip.textContent=t.name
  node.replaceChildren(markEarned(chip,t,entry.level))
  return
 }
 if(!art)art=new Promise((resolve,reject)=>{
  const s=document.createElement('script')
  s.src='/public/assets/titles/art.js?v=water91m-grades'
  s.onload=resolve;s.onerror=()=>{art=null;reject()}
  document.head.append(s)
 })
 Promise.all([art,document.fonts.load('600 16px "Unbounded"',t.name).catch(()=>{})]).then(()=>{
  if(node.paintToken===token&&node.textContent===label&&node.isConnected)
  {
   const badge=window.rsBadge(t,level,label,236,!!entry.level,compact)
   node.replaceChildren(markEarned(badge,t,entry.level))
  }
 }).catch(()=>{})
}
function summary(){
 for(const id of ['achCount','achTotal']){
  const wallet=el(id)
  wallet.replaceChildren()
  for(const grade of grades){
   const coin=document.createElement('span')
   coin.className='ach-coin'
   coin.title=grade+' · +'+model.xpByGrade[grade]+' XP mỗi mốc'
   coin.innerHTML=stone(grade)+model.stones[grade]
   wallet.append(coin)
  }
 }
 const chosen=model.items.find(x=>x.id===model.title)
 const best=chosen||model.items.filter(x=>x.level).sort((a,b)=>b.level-a.level)[0]
 const feature=el('achFeatured')
 if(best){
  feature.innerHTML='<div></div><small></small>'
  feature.lastChild.textContent=(chosen?'Đang đeo':'Đã mở')+' · Cấp '+best.level
  paint(feature.firstChild,best)
 }else feature.textContent='Theo dõi tiến độ và mở danh hiệu cho Namecard.'
}
document.fonts.load('500 13px Inter','Điều kiện').then(()=>{
 for(const line of list.querySelectorAll('.ach-rule'))line.style.setProperty('--fit',conditionSize(line.textContent)+'cqw')
}).catch(()=>{})
const visible=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries)if(isIntersecting){
  visible.unobserve(target);paint(target,target.entry)
 }
},{root:list,rootMargin:'120px'})
const grades=['Thông thường','Đặc biệt','Hiếm','Cao cấp','Cực phẩm']
const areas=[...new Set(catalog.map(t=>t.area))].sort((a,b)=>a.localeCompare(b,'vi'))
const rarity=x=>byId.get(x.id)?.rarities[(x.level||1)-1]
const stones=[
 [3,'#b7c3d4','#53647a','#f2f6ff'],
 [4,'#54cdff','#1454bf','#ccf7ff'],
 [5,'#d595ff','#7c24c9','#f9d9ff'],
 [6,'#ffd744','#bf6104','#fff7ae'],
 [8,'#ff5058','#a10b23','#ffe6e6']
]
let gemSerial=0
function stone(grade){
 const index=grades.indexOf(grade),[n,base,deep,light]=stones[index]
 const count=n>4?n*2:n
 const ring=(r,inner)=>Array.from({length:count},(_,i)=>{
  const theta=Math.PI*2*i/count-Math.PI/2
  const radius=n>4&&i%2?inner:r
  return [16+radius*Math.cos(theta),16+radius*Math.sin(theta)+(n===3?2:0)].map(v=>v.toFixed(1)).join(',')
 })
 const outer=ring(14.5,9.5),inside=ring(8,6.8)
 const rubyFacets=['#ffb3ab','#ff5151','#cf1138','#870721','#ff3a47','#ff8787','#d8112d','#ad0626']
 let facets=''
 for(let i=0;i<count;i++){
  const j=(i+1)%count
  const hue=n===8?rubyFacets[Math.floor(i/2)]:[light,base,deep,base,deep,light][i%6]
  facets+='<polygon points="'+[outer[i],outer[j],inside[j],inside[i]].join(' ')+'" fill="'+hue+'"/>'
  facets+='<polygon points="'+[outer[i],inside[j],inside[i]].join(' ')+'" fill="'+(i%2?'#fff':'#120834')+'" opacity=".24"/>'
  facets+='<polygon points="'+inside[i]+' '+inside[j]+' 16,15" fill="'+(n===8?rubyFacets[(i+1)%8]:i%2?base:deep)+'"/>'
 }
 const gradient='ach-prism-'+(++gemSerial)
 const prism=n!==8?'':'<defs><linearGradient id="'+gradient+'" x2="1" y2="0.7">'+rubyFacets.map((c,i)=>'<stop offset="'+i/7+'" stop-color="'+c+'"/>').join('')+'</linearGradient></defs><polygon points="'+outer.join(' ')+'" fill="url(#'+gradient+')" opacity=".55"/>'
 return '<svg class="ach-gem"  role="img" aria-label="'+grade+'" viewBox="0 0 32 32"><polygon points="'+outer.join(' ')+'" stroke="'+light+'" stroke-width="2" stroke-linejoin="round"/>'+facets+prism+'<path fill="white" opacity=".93" d="M12 6l1.1 4.6L17 12l-3.9 1.1L12 17l-1.3-3.9L7 12l3.7-1.4Z"/></svg>'
}
function milestones(t,x,secret){
 const levels=t.levels,l=x.level,max=levels.length,next=levels[Math.min(l,max-1)]
 const prev=levels[l-1]||0
 // Use equal intervals so that closely spaced thresholds stay readable.
 const fraction=l===max?1:(l+Math.max(0,Math.min(1,(x.value-prev)/(next-prev))))/max
 const tone=grades.indexOf(t.rarities[Math.min(l,max-1)])
 const dots=levels.map((target,i)=>{
  const label='Cấp '+(i+1)+' · '+(secret?'?':target)+' · +'+model.xpByGrade[t.rarities[i]]+' XP'
  return '<span class="ach-stop '+(i<l?'won':'')+'" style="left:'+(100*(i+1)/max)+'%" title="'+label+'" aria-label="'+label+'">'+(i<l?stone(t.rarities[i]):'<i class="ach-pending" aria-label="Chưa đạt"></i>')+'<b>'+(secret?'?':target)+'</b></span>'
 }).join('')
 const value=secret?'? / ?':(l===max?'Hoàn tất':x.value+' / '+next)
 return '<div class="ach-meter" data-empty="'+(fraction===0)+'" data-tone="'+tone+'" style="--p:'+fraction+';--end:'+(l===max?0:19)+'px" aria-label="Cấp '+l+' trên '+max+'"><span class="ach-count">'+value+'</span><div class="ach-stops">'+dots+'</div></div>'
}

function groups(rows){
 const sections=new Map()
 for(const x of rows){
  const t=byId.get(x.id)
  const name=t?t.area:x.id.startsWith('streak-')?'Danh hiệu chuỗi':'Tùy chọn hiển thị'
  const order=t?(x.level?0:1):x.tier?0:2
  const key=order+'-'+name
  if(!sections.has(key))sections.set(key,{name,order,items:[]})
  sections.get(key).items.push(x)
 }
 const result=Array.from(sections.values())
 result.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name,'vi'))
 for(const g of result)g.items.sort((a,b)=>grades.indexOf(rarity(a))-grades.indexOf(rarity(b))||(a.tier||0)-(b.tier||0))
 return result
}
let status=''
function selectStatus(next){
 status=next
 for(const tab of dialog.querySelectorAll('[data-ach]')){
  tab.classList.toggle('active',tab.dataset.ach===next)
  tab.setAttribute('aria-pressed',String(tab.dataset.ach===next))
 }
}
const ruler=document.createElement('canvas').getContext('2d')
function conditionSize(text){
 ruler.font='500 100px Inter, sans-serif'
 return Math.floor(1000000/ruler.measureText(text).width)/100
}
function render(){
 if(!model)return
 const q=el('achSearch').value.trim().toLocaleLowerCase('vi'),area=el('achArea').value
 visible.disconnect();list.replaceChildren();list.scrollTop=0
 const matches=model.items.filter(x=>{
  const t=byId.get(x.id),l=x.level,secret=t.type==='Bí mật'&&!l
  return (!area||t.area===area)&&(secret?'bí mật':t.name.toLocaleLowerCase('vi')).includes(q)&&
   (!status||({owned:l,locked:!l,max:l===t.levels.length,limited:t.type==='Giới hạn'})[status])
 })
 let prev=-1
 for(const group of groups(matches)){
  if(prev!==group.order){
   const heading=document.createElement('h3')
   heading.textContent=group.order?'Chưa nhận':'Đã nhận'
   list.append(heading);prev=group.order
  }
  const section=document.createElement('section')
  const title=document.createElement('h4')
  title.textContent=group.name
  section.append(title);list.append(section)
  for(const x of group.items){
   const t=byId.get(x.id),max=t.levels.length,l=x.level,selected=model.title===x.id
   const secret=t.type==='Bí mật'&&!l
   const card=document.createElement('article'),target=t.levels[Math.min(l,max-1)]
   card.className='ach-card'+(selected?' equipped':'')+(l?'':' locked')
   section.append(card)
   const condition=secret?'Điều kiện sẽ hiện khi bạn mở danh hiệu.':t.rule.replace('#',target)
   card.dataset.id=x.id
   const state=selected?'Gỡ':l?'Đeo':''
   const verb=selected?'Gỡ danh hiệu':'Đeo danh hiệu'
   card.innerHTML=`<div class="ach-art"></div>
    <p class="ach-rule" style="--fit:${conditionSize(condition)}cqw">${condition}</p>
    <div class="ach-base">${milestones(t,x,secret)}
    ${l?'<button type="button" class="ach-equip" aria-pressed="'+selected+'" aria-label="'+verb+' '+t.name+'" title="'+verb+'">'+state+'</button>':''}</div>`
   const frame=card.querySelector('.ach-art');frame.entry=x;frame.textContent=secret?'Danh hiệu bí mật':t.name
   visible.observe(frame)
   if(!l)continue
  card.querySelector('button').onclick=async()=>{
   if(list.inert)return
   const owner=uid
   list.inert=true
   try{
    const res=await requestAPI(api,{method:'PATCH',body:JSON.stringify({title:selected?'auto':x.id})})
    if(owner!==uid)return
    model.title=res.title;summary()
    const y=list.scrollTop;render();list.scrollTop=y
    el('achNote').textContent=selected?'Đã trở về danh hiệu chuỗi.':'Đang đeo '+t.name+' trên Namecard.'
   }catch(e){el('achNote').textContent=e.message}
   finally{list.inert=false}
  }
 }
 }
 if(!list.children.length)list.textContent='Không tìm thấy danh hiệu phù hợp.'
}
let timer,again=false,bannerTimer,banner,lastNotice=0
function dismiss(){
 clearTimeout(bannerTimer)
 banner?.remove()
 banner=null
}
function acknowledge(ack){
 requestAPI(api,{method:'POST',body:JSON.stringify({ack})}).catch(()=>{})
}
function celebrate(awards){
 if(!awards?.length)return
 const ack=awards[awards.length-1].notice
 if(ack<=lastNotice){acknowledge(ack);return}
 awards=awards.filter(a=>a.notice>lastNotice)
 dismiss()
 const last=awards[awards.length-1],t=byId.get(last.id)
 const xp=awards.reduce((sum,a)=>sum+a.xp,0)
 banner=document.createElement('aside')
 banner.id='achBanner'
 banner.setAttribute('role','status')
 banner.setAttribute('aria-live','polite')
 banner.setAttribute('popover','manual')
 banner.innerHTML=stone(rarity(last))+'<div><small></small><strong></strong></div><output>+'+xp+' XP</output><button type="button" aria-label="Đóng thông báo">×</button>'
 const old=awards.filter(a=>a.backfill).length
 banner.querySelector('small').textContent=old===awards.length?'Cộng bù XP thành tựu':old?'Thành tựu mới và XP cộng bù':'Thành tựu mới'
 banner.querySelector('strong').textContent=awards.length===1?t.name+' · Cấp '+last.level:
  (new Set(awards.map(a=>a.id)).size===1?t.name+' · ':'')+awards.length+' mốc thành tựu'
 banner.title=awards.map(a=>byId.get(a.id).name+' · Cấp '+a.level+' (+'+a.xp+' XP)').join('\n')
 banner.querySelector('button').onclick=dismiss
 if(banner.showPopover){
  document.body.append(banner)
  banner.showPopover()
 }else (document.querySelector('dialog[open]')||document.body).append(banner)
 lastNotice=ack;acknowledge(ack)
 bannerTimer=setTimeout(dismiss,6200)
 window.rsJourney?.refresh()
}
function schedule(delay=650){
 if(!uid||timer)return
 timer=setTimeout(()=>{
  timer=null
  if(document.hidden)return
  if(pending)again=true
  else load(true)
 },delay)
}
function changed(url,method,data){
 if(!uid||typeof url!=='string'||method==='GET'||url===api||url.startsWith('/api/auth/'))return
 if(url.endsWith('/heartbeat')&&!data?.updates?.length)return
 if(/\/(ping|selection|typing|presence)$/.test(url))return
 schedule()
}
async function load(background=false){
 if(!uid||pending)return
 const owner=uid
 clearTimeout(timer);timer=null
 pending=true
 if(!background)el('achNote').textContent='Đang cập nhật tiến độ…'
 try{
  const data=await requestAPI(api)
  if(owner!==uid)return
  const update=!background||!model||model.title!==data.title||JSON.stringify(data.items)!==JSON.stringify(model.items)
  model=data
  if(update){
   summary()
   el('achNote').textContent=''
   if(dialog.open){
    const y=list.scrollTop
    render()
    if(background)list.scrollTop=y
   }
  }
  celebrate(data.awards)
 }catch(e){
  if(owner===uid&&!background)el('achNote').textContent='Chưa tải được thành tựu. Hãy đóng và mở lại.'
 }finally{
  if(owner===uid){
   pending=false
   if(again){again=false;schedule()}
  }
 }
}
window.rsTitles={paint,changed,groups,rarity,stone,account(id){
 if(id===uid)return
 dismiss();clearTimeout(timer);timer=null;again=false
 lastNotice=0;uid=id;pending=false;model=null;dialog.close();list.replaceChildren();visible.disconnect()
 el('achFeatured').textContent='';el('achCount').textContent=''
 el('achSearch').value=el('achArea').value='';selectStatus('')
 el('achNote').textContent=el('achTotal').textContent=''
 if(id)schedule(700)
}}
new MutationObserver(()=>{if(el('account').classList.contains('active-page'))load()}).observe(el('account'),{attributes:true,attributeFilter:['class']})
for(const area of areas)el('achArea').add(new Option(area,area))
for(const tab of dialog.querySelectorAll('[data-ach]'))tab.onclick=()=>{selectStatus(tab.dataset.ach);render()}
for(const id of ['achSearch','achArea'])el(id).oninput=render
el('achOpen').onclick=()=>{dialog.showModal();render();load()}
el('achClose').onclick=()=>dialog.close()
document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(1200)})
// Reconcile incoming likes, votes and other changes without an action on this device.
setInterval(()=>{if(uid&&!document.hidden&&document.hasFocus())schedule(500)},90000)
dialog.onclose=()=>{visible.disconnect();list.replaceChildren()}
setInterval(()=>{
 if(!uid||document.hidden||!document.hasFocus())return
 const tick=window.rsBookPage?.()||(el('documentViewerModal')?.open&&currentViewingDocId?{book:'doc',page:Number(currentViewingDocId),pages:1}:null)
 if(tick)requestAPI(api,{method:'POST',body:JSON.stringify(tick)}).then(()=>schedule()).catch(()=>{})
},20000)
})()
