# NavaDL v1.0.0 — Tải video TikTok & Instagram (Chrome Extension, MV3)

## Cài đặt

1. Mở Chrome, vào `chrome://extensions`
2. Bật **Developer mode** (góc phải trên)
3. Bấm **Load unpacked** → chọn thư mục `D:\CongViec\AFF\Tool\NavaDL\` (thư mục chứa file `manifest.json`)
4. Xong. Icon NavaDL xuất hiện trên thanh công cụ.

Cập nhật code mới: chạy `download-code.bat` trong thư mục đó, rồi vào `chrome://extensions` bấm nút refresh (↻) trên thẻ NavaDL.

## Cách dùng

### 1. Tải 1 video — di chuột vào video
- Mở một video TikTok hoặc Instagram.
- Di chuột vào video → nút tròn đỏ **⬇** hiện ở góc phải trên **của đúng video đó**.
- Bấm nút → video tải về, **không logo, chất lượng cao nhất** mà TikTok/IG cho phép.
- Cũng có thể bấm icon NavaDL trên thanh công cụ → **Tải video đang xem**.

### 2. Tải cả kênh — tự động
- Mở trang kênh TikTok (`tiktok.com/@tenkenh`) hoặc Instagram (`instagram.com/tenkenh`).
- Bấm icon NavaDL → nhập **số lượng video** muốn tải (mặc định 10, tối đa 200) → bấm **Tải cả kênh**.
- Extension tự thu thập danh sách rồi tải từng video, có thanh tiến độ + nhật ký. Bấm **Dừng** để dừng giữa chừng.
- TikTok: lấy danh sách qua API của TikTok (nhanh, không cần cuộn).
- Instagram: thử API `web_profile_info` trước, nếu không được thì tự cuộn lưới profile, thu link từng bài rồi tải — chậm hơn (khoảng 1,2 giây/bài) để tránh bị IG giới hạn.

### 3. Tên file — format chuẩn
```
{STT}-{Nền tảng}_{tên kênh}_{số view}_{số comment}_{ngày đăng}.mp4
```
Ví dụ: `1-TikTok_mayanightrides_1523400_842_2026-12-15.mp4`

- STT bắt đầu từ 1 cho mỗi lượt tải (tải lẻ = 1; tải cả kênh = 1, 2, 3…).
- View/comment là số thô (không K, không dấu phẩy); không đọc được thì ghi `0` — không bịa số.
- Ngày đăng dạng `YYYY-MM-DD`; không đọc được thì lấy ngày hôm nay.
- Tên kênh và các thành phần được làm sạch để lưu được trên Windows (bỏ ký tự `\/:*?"<>|`).

### 4. Chọn nơi lưu video
- Bấm **Chọn thư mục lưu** trong popup → chọn thư mục trên máy (ví dụ `D:\Video`).
- Từ đó video tải về sẽ ghi thẳng vào thư mục đó, giữ nguyên tên file chuẩn.
- Chưa chọn thư mục → video lưu vào thư mục **Downloads mặc định** của Chrome.
- Tích **"Hỏi nơi lưu mỗi lần tải"** → mỗi lần tải Chrome hiện hộp thoại Save As để anh chọn chỗ.

## Giới hạn thật — đọc trước khi dùng

- **TikTok không logo:** extension ưu tiên `downloadAddr` (link không watermark) từ dữ liệu trang/API TikTok. Nếu TikTok không trả link này nữa (đổi API, video bị hạn chế, chưa đăng nhập) thì sẽ tải link phát thường — vẫn là video gốc chất lượng cao nhất nhưng có thể còn logo. Không có cách nào "ép" TikTok nhả link không logo nếu nó không cấp.
- **Instagram:** video IG vốn không có watermark nên link lấy từ thẻ `<video>` là bản gốc. Tải cả kênh IG cần **đăng nhập Instagram** trên trình duyệt đó; tài khoản mới/ít hoạt động dễ bị IG chặn khi tải nhiều — nên tải từng đợt nhỏ (10–20 video) và giãn ra.
- **Chọn thư mục lưu:** Chrome không cho extension tự ghi ra ổ đĩa tùy ý. Cơ chế ở đây là File System Access API: anh chọn thư mục 1 lần, Chrome nhớ quyền đó; mỗi lần mở Chrome lại, lần ghi đầu tiên có thể hiện hộp xin quyền lại — bấm **Allow** là xong. Nếu ghi vào thư mục thất bại vì bất kỳ lý do gì, extension tự rơi về cách tải thường (Downloads mặc định) chứ không báo lỗi mất video.
- **Tải cả kênh TikTok** dùng API nội bộ của TikTok — nếu TikTok đổi API thì tính năng này cần cập nhật extension.
- Extension chỉ tải video **anh đang xem / kênh anh mở** — không quét ngầm, không tải trộm.
- Chỉ dùng để tải video của chính anh hoặc video được phép tải lại. Tôn trọng bản quyền và điều khoản của TikTok/Instagram.

## Cấu trúc file

| File | Vai trò |
|---|---|
| `manifest.json` | Khai báo MV3, quyền, content script, popup, background |
| `content.js` | Nút hover, đọc metadata, thu danh sách kênh |
| `content.css` | Kiểu nút download nổi |
| `background.js` | Đặt tên file, chọn đường tải, hàng đợi |
| `offscreen.html` / `offscreen.js` | Ghi file vào thư mục đã chọn (File System Access API) |
| `popup.html` / `popup.css` / `popup.js` | Giao diện popup: số lượng, nút tải, chọn thư mục, tiến độ |
| `icons/` | Icon 16/48/128 |
| `download-code.bat` / `upload-code.bat` | Đồng bộ code với GitHub (repo `vuhungdesigner1/NavaDL`) |
