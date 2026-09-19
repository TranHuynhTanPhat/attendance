# Kiểm thử trên thiết bị thật — phần học tiếng Trung

Những việc **không thể kiểm bằng máy tự động** (đã kiểm bằng Chromium + service worker + micro giả, nhưng chưa trên thiết bị và giọng thật). Người thử điền cột "Kết quả" (Đạt / Lỗi + mô tả ngắn + ảnh chụp nếu có).

**Chuẩn bị:** mở bản production của web (không phải máy dev), đăng nhập bằng tài khoản học sinh, chọn cấp HSK 1. Mỗi mục ghi rõ máy/trình duyệt/phiên bản hệ điều hành đã dùng.

## 1. iPhone / iPad — Safari (ưu tiên cao nhất, chưa thử lần nào)

| # | Cách thử | Kỳ vọng | Kết quả |
|---|---|---|---|
| 1.1 | Mở bài Từ vựng, bấm nút loa | Nghe giọng tiếng Trung. Nếu máy **không có giọng zh-CN** thì nút loa bị khoá kèm gợi ý cài giọng (Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → Tiếng Trung) — không được im lặng | |
| 1.2 | Bài tập nghe: bấm phát, đổi **Tốc độ nghe** 0.6× / 0.75× / 0.9× / 1× | Tốc độ nghe **khác nhau rõ rệt** giữa các mức bằng giọng thật (đây là điều máy tự động không nghe được) | |
| 1.3 | Luyện phát âm → bấm ghi âm | Hộp xin quyền micro hiện; ghi được; sóng âm chạy; sau khi dừng có điểm từng âm tiết. Từ chối quyền → thông báo hướng dẫn bật lại, nút ghi vẫn bấm lại được | |
| 1.4 | Nghe lại bản ghi (nút "Nghe lại") | Phát được (Safari ghi định dạng mp4, khác Chrome) | |
| 1.5 | Thoát khỏi màn phát âm | Biểu tượng micro trên thanh trạng thái **tắt ngay** (micro được nhả) | |
| 1.6 | Lộ trình → tải một bài về → bật **chế độ máy bay** → mở lại app (đóng hẳn rồi mở) | Bài đã tải học được: Từ vựng, Ngữ pháp, Luyện viết (nét chữ), Phát âm. Dải "Bạn đang offline" hiện | |
| 1.7 | Thi thử → tải đề về → máy bay → làm và nộp bài | Làm được, có màn Kết quả | |
| 1.8 | Thêm vào Màn hình chính (Chia sẻ → Thêm vào MH chính) | Có biểu tượng và tên; mở ra chạy toàn màn hình (chưa có biểu tượng/tên thật — hiện là placeholder) | |
| 1.9 | Sau khi tải bài, **không mở app 7 ngày** rồi mở lại (iOS có thể dọn dữ liệu web) | Nếu dữ liệu bị dọn: nút tải quay về "Tải về để học offline", **không** báo "Đã tải" sai sự thật | |
| 1.10 | Viết chữ Hán bằng ngón tay (bài Luyện viết) | Nét vẽ mượt, cuộn trang không bị tranh với nét vẽ | |

## 2. Android — Chrome

| # | Cách thử | Kỳ vọng | Kết quả |
|---|---|---|---|
| 2.1 | Như 1.1 – 1.5 | Như trên. Android báo mã ngôn ngữ dạng `zh_CN` (gạch dưới) — vẫn phải nhận ra giọng tiếng Trung | |
| 2.2 | Menu ⋮ → "Cài đặt ứng dụng" / "Thêm vào màn hình chính" | Cài được PWA; mở ra không có thanh địa chỉ | |
| 2.3 | Như 1.6, 1.7 | Học và thi thử được khi tắt mạng | |
| 2.4 | Kéo-thả sắp xếp câu bằng ngón tay; và bằng cách chạm lần lượt | Cả hai cách đều dùng được, cuộn trang không kích hoạt kéo nhầm | |

## 3. Máy tính — Chrome, Edge, Firefox, Safari (macOS)

| # | Cách thử | Kỳ vọng | Kết quả |
|---|---|---|---|
| 3.1 | Luyện phát âm bằng micro laptop, rồi bằng tai nghe có micro | Điểm hợp lý với cách đọc thật (xem mục 6 để thu số liệu chỉnh ngưỡng) | |
| 3.2 | Đọc **cố ý sai thanh** (vd đọc mā thay cho má) | Điểm thấp và báo nghe ra thanh khác; **không** cho ~50 điểm như đọc đúng | |
| 3.3 | Từ có thanh 3 ở đáy (giọng "két"/creaky) | Vẫn tách được âm tiết; nếu báo "chưa tách được" thì ghi lại từ nào, giọng ai | |
| 3.4 | Mở app bằng `http://<IP-máy-dev>:4200` (không phải HTTPS/localhost) | Nút ghi âm báo rõ "trang cần HTTPS" thay vì im lặng | |

## 4. Triển khai thật (Vercel) và cập nhật phiên bản

| # | Cách thử | Kỳ vọng | Kết quả |
|---|---|---|---|
| 4.1 | Mở `/ngsw.json` và `/ngsw-worker.js` trên tên miền thật | Trả về nội dung JSON/JS (**không** phải trang HTML — rewrite catch-all của Vercel có thể nuốt chúng) | |
| 4.2 | DevTools → Application → Service Workers | Đã đăng ký và "activated" | |
| 4.3 | Triển khai một phiên bản mới, mở lại app đang mở sẵn | Hiện dải "Có phiên bản mới của ứng dụng" + nút "Tải lại"; bấm thì cập nhật (**chưa từng được kích hoạt trong test**) | |
| 4.4 | Chrome desktop: biểu tượng cài đặt ở thanh địa chỉ | Có thể cài PWA | |
| 4.5 | Làm đầy dung lượng (DevTools → Application → Storage → giả lập quota thấp) rồi tải bài | Báo "thiết bị hết dung lượng lưu trữ", không để lại gói nửa vời | |

## 5. Đăng nhập, đồng bộ nhiều máy (sau khi làm phần đồng bộ tiến độ)

| # | Cách thử | Kỳ vọng | Kết quả |
|---|---|---|---|
| 5.1 | Học vài bài trên điện thoại, đăng nhập cùng tài khoản trên laptop | Laptop thấy đủ tiến độ, thẻ ôn tập, huy hiệu | |
| 5.2 | Hai máy cùng học **khi offline**, rồi cùng có mạng lại | Cả hai máy ra cùng kết quả gộp; không mất thẻ/tiến độ của máy nào | |
| 5.3 | Đăng xuất, đăng nhập tài khoản khác trên cùng máy | Không lẫn dữ liệu giữa hai tài khoản | |

## 6. Thu mẫu giọng để hiệu chỉnh chấm thanh điệu

Ngưỡng chấm (`WRONG_TONE_CAP = 40`, 4 nửa cung, `MIN_RMS`) **chưa hiệu chỉnh trên người thật**. Cần dữ liệu để chỉnh:

1. Mở màn phát âm của một bài với `?debug=1` (vd `/learn/hsk1-l01/pronounce?debug=1`).
2. Mỗi người thử (≥ 5 người; nam/nữ/trẻ/người lớn; tốt nhất có người bản ngữ) đọc **từng từ** của bài, lần lượt cho mỗi thanh 1–4:
   - đọc **đúng** → chọn "Đọc đúng thanh";
   - **cố ý sai** sang thanh khác → chọn "Cố ý đọc sai thanh".
3. Điền "Người nói" bằng nhãn **không có tên thật** (vd `nu-25-laptop`, `nam-40-tai-nghe`), bấm **Tải dữ liệu (JSON)**. Tệp chỉ chứa cao độ và năng lượng theo thời gian — **không có âm thanh**, không gửi đi đâu.
4. Gom các tệp vào một thư mục và chạy: `cd apps/web && bun run tone:calibrate -- <thư-mục>`. Kết quả cho biết điểm theo thanh, tỉ lệ chấp nhận nhầm khi đọc sai, ngưỡng tách tốt nhất và người nói/micro bất thường. Sửa hằng số trong `src/app/core/speech/tone.util.ts` rồi chạy lại (script chấm lại từ dữ liệu thô nên không cần thu lại).

## 7. Nội dung (giáo viên tiếng Trung)

Chạy `cd apps/web && bun run content:review` để xuất `content-review.csv` (mọi từ, câu ví dụ, ngữ pháp, hội thoại, bài tập, đề thi thử). Giáo viên điền 3 cột cuối (Kết luận / Sửa lại thành / Ghi chú) rồi gửi lại file. **Không nên soạn thêm HSK 2–9 cho tới khi HSK 1 đã được rà.**

## 8. Kiểm tra tương phản màu (đã làm bằng máy)

Đã quét bằng axe-core (luật `color-contrast`) 34 màn (màn cũ, quản trị, học tập) × 3 độ rộng (375/768/1280) × 2 giao diện: **0 vi phạm** sau khi làm đậm `--fg-muted`, `--fg-subtle`, `--tone-5` ở giao diện sáng (trước đó 196 chỗ chữ phụ đạt chỉ 2,5–4,4:1). Nếu thêm màn mới, quét lại; người thử nên **nhìn bằng mắt** cả hai giao diện ở điện thoại ngoài trời nắng.
