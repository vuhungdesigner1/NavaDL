# TESTS.md — NavaDL v1.0.0

## Đã kiểm tra trên máy Linux (15/12/2026)

| Kiểm tra | Kết quả |
|---|---|
| `python3 -m json.tool manifest.json` — manifest parse được | ✅ PASS |
| `node --check` trên `content.js`, `background.js`, `offscreen.js`, `popup.js` | ✅ PASS (không lỗi cú pháp) |
| Mọi file khai báo trong manifest đều tồn tại (`background.js`, `content.js`, `content.css`, `popup.html`, `icons/icon16/48/128.png`) | ✅ PASS |
| Icon PNG hợp lệ (đọc được bằng PIL, đúng kích thước 16/48/128, RGBA) | ✅ PASS |
| Logic đặt tên file `buildFilename` (background.js) | ✅ Kiểm bằng tay: `1-TikTok_mayanightrides_1523400_842_2026-12-15.mp4` — đúng format yêu cầu; ký tự lạ được sanitize, số view/comment về số thô, ngày sai format về ngày hôm nay |
| `download-code.bat` / `upload-code.bat` | ✅ Chỉ dùng `goto` + label, không có `if (...)` và không có `&&` sau `if defined`; đã chuyển CRLF |
| `offscreen.html` tham chiếu đúng `offscreen.js`; `popup.html` tham chiếu đúng `popup.css` + `popup.js` | ✅ PASS |

## CHƯA kiểm tra — cần test trên máy của anh (DESKTOP-FUJI, Chrome, đã đăng nhập TikTok/IG)

- [ ] Load unpacked: Chrome có nhận extension không, có báo lỗi quyền nào không
- [ ] Di chuột vào 1 video TikTok → nút ⬇ có hiện đúng video đó không; bấm → file về có đúng tên `1-TikTok_...mp4`, không logo, chất lượng cao nhất không
- [ ] Di chuột vào 1 reel Instagram → tương tự, tên `1-Instagram_...mp4`
- [ ] Popup → nhập số lượng → **Tải cả kênh** TikTok: đủ số video không, STT có tăng 1,2,3… không, có video nào lỗi không
- [ ] **Tải cả kênh** Instagram: thu thập đủ không, tốc độ có bị IG chặn không
- [ ] **Chọn thư mục lưu**: chọn `D:\...` → video có ghi đúng thư mục đó không; đóng Chrome mở lại → lần ghi đầu có xin quyền lại không
- [ ] Tích **Hỏi nơi lưu mỗi lần tải** → có hiện hộp Save As không
- [ ] Chưa chọn thư mục → file có rơi về Downloads mặc định không

**Kết luận:** code đã sạch về cú pháp và cấu trúc, nhưng chưa có test tải thật nào trên TikTok/Instagram (không có trình duyệt đăng nhập ở đây). Anh test theo checklist trên rồi báo lỗi nào gặp — sửa theo lỗi thật.

## Sửa sau build (15/12, kiểm lại trước khi giao)
- background.js: bỏ chuyển tiếp NAVADL_CHANNEL_PROGRESS (gây vòng lặp vô hạn vì background tự nhận lại tin mình gửi qua runtime.sendMessage; tin từ content script đã tới popup trực tiếp). Đã kiểm lại bằng node --check.
- manifest.json: bỏ `web_accessible_resources: []` rỗng (MV3 yêu cầu dạng object, để rỗng dễ bị Chrome báo).
