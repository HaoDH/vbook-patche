# vBook 1.3.3 AI12.1 — sửa Khám phá không tải nội dung

Nhật ký điện thoại AI12 ghi ClassCastException: koi cannot be cast to sxi tại qoj.C khi mở nguồn trong Khám phá. Nhánh kiểm tra ngôn ngữ của bản vá đã dùng nhầm state h0 của màn khám phá; state ngôn ngữ biên tập của1.3.3 là g0. Getter ngôn ngữ cũng đã được1.3.3 thay bằng trường c.

Sửa nhánh này để chỉ đọc state biên tập khi đang chọn extension AI được hỗ trợ; kiểm tra kiểu trước khi dùng, dùng trường native c, còn nguồn khác tiếp tục nhánh gốc. Đồng thời sửa ánh xạ profile AI của lớp cha: provider W, model S, style T, ngôn ngữ Y/Z, cấu hình g0. Không sửa dữ liệu truyện, nguồn, cấu hình API hay extension.

Bổ sung kiểm tra hồi quy Khám phá/profile,31 hợp đồng reflection; sửa bộ đối chiếu để không chấp nhận nhầm getter bị bỏ qua lớp Object. Tất cả nhóm host,7.695 tham chiếu native và kiểm tra TTS đạt. APK v2/v3, zipalign và đối chiếu16.908 lớp đạt; chỉ classes.dex/classes3.dex đổi. Morphe áp thật:18 phương thức,25.440 lớp/115.029 phương thức stock và54 helper đúng bản dựng. Cùng khóa ký cũ, đã cài đè thành công lên điện thoại bằng USB. Kiểm tra Khám phá trực tiếp đang chờ mở khóa màn hình; chưa tuyên bố đã xác nhận giao diện trên thiết bị.

Morphe1.10.1 cập nhật mục Native reader AI (vBook1.3.3). Extension hiện tại giữ nguyên.

# vBook 1.3.3 AI12 — ARM64

Cập nhật từ APK ARM64 chính thức 1.3.3, versionCode35. SHA256 gốc: 7c1798e9c7e0046651ba03e55e5257ea9bb18f4a22411ae6ccf74b82700571cf; khớp cả SHA512 trong latest-android.yml. Giữ skin toàn ứng dụng và chế độ chống say xe của bản gốc.

Giữ hàng đợi AI trong menu chương, biên tập/lưu vào kho chương, mở bản dịch đã lưu, giữ vị trí đọc và bảo vệ tên chương. Bao gồm bản sửa TTS không ghép lặp tiêu đề của AI11.1. Giữ các cập nhật extension trên GitHub: DeepSeek1.12.0 và Local1.6.0; không thay cấu hình/API key.

APK ký cùng chứng chỉ các bản trước để cài đè. Morphe1.10.0 thêm mục Native reader AI (vBook1.3.3), dùng APK gốc ARM64 versionCode35; các mục1.3.2/1.3.1 và cũ giữ nguyên.

1.3.3 đổi tên lớp, bỏ getter DTO và gộp tiện ích phân tích nội dung. Đã chuyển18 phương thức trên nền stock mới; đọc trực tiếp trường native tương đương cho getter đã bỏ. Hàng đợi giữ tiện ích phân tích HTML và bỏ chú thích tương đương để tạo cache key. Các điểm coroutine và trạng thái Compose được chuyển theo biến của bản mới.

Kiểm tra: toàn bộ nhóm host queue/storage/title/anchor/startup/TTS đạt, gồm104 tình huống coroutine và kiểm tra getter mới. 7.694 tham chiếu native không thiếu;24 hợp đồng reflection và kiểm tra đúng biến stage/commit đạt. APK ký v2/v3, zipalign và đối chiếu16.908 lớp trong DEX thay đổi đạt; chỉ classes.dex/classes3.dex thay đổi, manifest/tài nguyên/thư viện native giữ nguyên. Morphe áp thật:18 phương thức,25.440 lớp stock/115.029 phương thức kiểm chứng,54 helper trùng bản dựng. Guard từ chối sai gói, phiên bản, versionCode và hàm gốc bị sửa.

140 kiểm tra extension đã đạt trên bản sao chuẩn hóa LF; kiểm tra so sánh mã của extension phụ thuộc xuống dòng LF. Không sửa nội dung extension.

Chưa kiểm tra trên điện thoại. Người dùng tự kiểm tra sau như đã thống nhất; không tuyên bố đã xác nhận runtime trên thiết bị.
