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

## v1.0.1 — sửa lỗi anh báo 15/12 (kênh @satisfyingfinds09, di chuột vào lưới kênh không thấy nút)
- Nguyên nhân thật: nút v1.0.0 neo vào container của thẻ <video>. Trang lưới kênh TikTok/IG không có thẻ <video> nào nên không có nút; container tìm được lại quá to nên nút trôi lên góc phải trang (đúng cái nút đỏ ở góc phải trong ảnh anh gửi).
- Sửa: 1 nút duy nhất position:fixed, dùng mouseover toàn trang để tìm ô đang hover — <video> đang phát, hoặc ô lưới <a href="/@user/video/ID"> (TikTok) / /reel/ /p/ (IG) — rồi đặt nút ở góc phải trên của đúng ô đó. Bấm nút trên ô lưới thì lấy metadata bằng API TikTok item/detail theo videoId, hoặc fetch trang bài IG.
- Đã kiểm: node --check cả 4 file JS pass, manifest parse pass, không còn tham chiếu scanVideos/attachButton cũ. Chưa test tải thật trên trình duyệt đăng nhập — anh test lại trên đúng kênh @satisfyingfinds09.

## v1.0.2 — sửa lỗi anh báo 15/12 11:35 (đã chọn thư mục mà vẫn hiện hộp Save As, tên file là UUID)
- Nguyên nhân: (1) Chrome thu hồi quyền ghi thư mục sau khi mở lại trình duyệt; offscreen gọi requestPermission nhưng không có user gesture nên bị từ chối ngay, extension rơi về chrome.downloads thường. (2) Nếu Chrome đang bật Settings > Downloads > 'Ask where to save each file before downloading' (hoặc ô 'Hỏi nơi lưu mỗi lần tải' trong popup đang tích) thì Chrome vẫn hiện Save As dù saveAs:false, và tên gợi ý lúc đó Chrome lấy từ link TikTok (dạng UUID, không .mp4) chứ không dùng tên chuẩn mình đặt.
- Sửa: popup xin requestPermission NGAY trong cú bấm 'Chọn thư mục lưu' (có gesture); offscreen chỉ queryPermission, không gọi requestPermission nữa; thêm nút 'Cho phép lại thư mục đã chọn' và 'Mở cài đặt Downloads Chrome' trong popup; khi rơi về tải thường mà thư mục đã chọn thì báo rõ cho anh biết lý do.
- Cách dùng đúng (không hỏi nữa): bỏ tích 'Hỏi nơi lưu mỗi lần tải' + tắt 'Ask where to save' trong chrome://settings/downloads + bấm 'Cho phép lại thư mục' sau mỗi lần mở lại Chrome.
- Đã kiểm: node --check cả 4 file JS pass, manifest parse pass.

## v1.0.3 (15/12) — sửa "vẫn hỏi nơi lưu + cứ save thì lỗi mạng"
- Bằng chứng thật (ảnh anh gửi 15/12 11:40): 2 file UUID trong lịch sử tải, trạng thái
  "Check internet connection". Nghĩa là extension đã rơi về tải thường
  (chrome.downloads + link TikTok gốc): hộp Save As hiện tên UUID do CDN đặt,
  rồi trình tải của Chrome bị CDN từ chối request (không có Referer/cookie của
  trang) nên tải lỗi.
- Sửa: (1) đã chọn thư mục thì KHÔNG rơi về tải thường nữa — ghi lỗi thì báo
  đúng lý do bằng tiếng Việt (need-grant / fetch HTTP / Failed to fetch);
  (2) host_permissions thêm CDN TikTok/IG (akamaized, tiktokv, tiktokcdn,
  fbcdn, cdninstagram) để offscreen fetch không bị CORS chặn;
  (3) chưa chọn thư mục thì background tự fetch bytes rồi tải qua blob URL
  (tránh CDN từ chối + sai tên); (4) popup thêm nút "Kiểm tra ghi thư mục"
  (ghi file navadl-test.txt, báo OK hay lỗi gì).
- Test tay trên máy anh: bấm "Kiểm tra ghi thư mục" phải ra OK; tải 1 video
  trên @satisfyingfinds09 phải về thẳng thư mục, tên 1-TikTok_...mp4, không
  hộp Save As. Nếu vẫn lỗi thì chụp đúng dòng báo lỗi (giờ nó nói rõ lý do).

## v1.0.4 (15/12) — sửa "lên 1.0.3 vẫn lỗi thu hồi quyền ghi"
- Bằng chứng thật (ảnh anh gửi 15/12 14:09): alert "Chrome đã thu hồi quyền ghi
  vào thư mục đã chọn". Đây là hành vi thật của Chrome: quyền ghi của thư mục
  đã chọn hay bị thu hồi sau khi mở lại Chrome / tải lại extension, nên lần
  tải sau offscreen queryPermission != granted -> need-grant.
- Sửa: (1) ghi thư mục lỗi thì KHÔNG để mất video nữa — tải tạm về Downloads
  bằng bytes tự fetch qua blob URL (tên chuẩn), đồng thời báo rõ cần cấp lại
  quyền; (2) mở popup là tự kiểm tra quyền ghi và hiện cảnh báo đỏ ngay nếu
  đã hết; (3) nút "Cho phép lại" phát hiện trạng thái bị chặn hẳn (denied)
  thì bảo chọn lại thư mục thay vì xin quyền vô ích.
- Test tay trên máy anh: mở popup xem có cảnh báo đỏ không; bấm "Cho phép
  lại" (Allow khi hỏi) hoặc chọn lại thư mục; tải 1 video phải về thẳng thư
  mục, tên 1-TikTok_...mp4. Nếu quyền vẫn chết thì file vẫn tải được về
  Downloads kèm cảnh báo, không lỗi nữa.

## v1.0.5 (15/12) — sửa "Failed to fetch" cả 2 đường (offscreen + blob)
- Nguyên nhân thật, ĐÃ KIỂM CHỨNG bằng dữ liệu thật: đọc trang video
  @satisfyingfinds09/video/7712914441137933599 thì link video (downloadAddr)
  nằm trên host v16-webapp-prime.us.tiktok.com — host này KHÔNG có trong
  host_permissions của manifest (chỉ có www.tiktok.com + vài CDN đoán mò).
  Extension fetch từ origin chrome-extension:// tới host không được cấp quyền
  thì Chrome chặn CORS -> TypeError "Failed to fetch", đúng lỗi anh gặp ở cả
  offscreen lẫn background. (Test fetch thẳng từ máy chủ Linux ra 403 — đó là
  do IP datacenter bị CDN chặn, không phải bằng chứng cho máy anh; máy anh có
  cookie TikTok + IP nhà nên fetch được, chỉ cần cấp quyền host.)
- Sửa: host_permissions thêm https://*.tiktok.com/*, *.us.tiktok.com/*,
  *.byteoversea.com/*, *.ibytedtos.com/*, *.ttwstatic.com/* (giữ các CDN cũ).
  Không đổi logic tải — chỉ mở quyền cho đúng host video thật.
- Test tay trên máy anh: kéo 1.0.5, refresh extension, tải 1 video trên
  @satisfyingfinds09 phải về thẳng thư mục, tên 1-TikTok_...mp4. Nếu vẫn
  "Failed to fetch" thì bước tiếp theo là fetch trong content script (ngữ
  cảnh trang TikTok, có sẵn Referer + cookie) rồi chuyển blob về background.
