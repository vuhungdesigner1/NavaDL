/* NavaDL background service worker (MV3) — v1.0.4
   - Đã chọn thư mục -> ghi qua offscreen + File System Access API.
     Ghi lỗi (hay gặp: Chrome thu hồi quyền ghi sau khi mở lại Chrome /
     tải lại extension) thì KHÔNG để mất video: tải tạm về Downloads bằng
     bytes tự fetch (tên chuẩn), và báo rõ cần cấp lại quyền thư mục.
   - Chưa chọn thư mục -> tự fetch lấy bytes rồi mới đưa cho chrome.downloads
     qua blob URL (tránh CDN từ chối + sai tên file).
   - Checkbox "Hỏi nơi lưu mỗi lần tải" -> saveAs: true.
*/
"use strict";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sanitize = (s) =>
  String(s == null ? "" : s).replace(/[^a-zA-Z0-9_.-]/g, "_").replace(/_+/g, "_").replace(/^[._]+|[._]+$/g, "") || "unknown";
const cleanNum = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.floor(Math.abs(n)) : 0; };

function buildFilename(meta, index) {
  const platform = meta.platform === "Instagram" ? "Instagram" : "TikTok";
  const channel = sanitize(meta.channel || "unknown");
  const views = cleanNum(meta.views);
  const comments = cleanNum(meta.comments);
  let date = String(meta.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = new Date().toISOString().slice(0, 10);
  return `${index}-${platform}_${channel}_${views}_${comments}_${date}.mp4`;
}

async function getSettings() {
  const s = await chrome.storage.local.get(["askEachTime", "folderName"]);
  return { askEachTime: !!s.askEachTime, folderName: s.folderName || "" };
}

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (contexts.length) return;
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["DOM_PARSER"],
    justification: "NavaDL ghi video vào thư mục người dùng đã chọn qua File System Access API."
  });
}

async function downloadViaOffscreen(url, filename) {
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ type: "NAVADL_OFFSCREEN_WRITE", url, filename });
  return res;
}

// Dịch mã lỗi ghi thư mục thành câu tiếng Việt anh đọc được
function vnOffscreenError(code) {
  if (code === "no-folder") return "Chưa chọn thư mục lưu — bấm icon NavaDL → 'Chọn thư mục lưu'.";
  if (code === "need-grant") return "Chrome đã thu hồi quyền ghi vào thư mục đã chọn — bấm icon NavaDL → 'Cho phép lại thư mục đã chọn' rồi tải lại.";
  if (code && code.indexOf("fetch HTTP") === 0) return "TikTok/IG từ chối tải video (" + code + ") — thử mở hẳn video đó ra rồi bấm nút lại.";
  if (code && /fetch|network|Failed to fetch/i.test(code)) return "Không tải được video từ TikTok/IG (" + code + ") — thử mở hẳn video đó ra rồi bấm nút lại, hoặc chụp dòng này gửi em.";
  if (code) return "Không ghi được vào thư mục đã chọn (" + code + ").";
  return "Không ghi được vào thư mục đã chọn.";
}

async function downloadViaBlob(url, filename, saveAs) {
  // Tự fetch lấy bytes rồi tải qua blob URL: tránh CDN TikTok từ chối trình
  // tải của Chrome ("Check internet connection") và tránh sai tên file
  // (UUID do CDN đặt). Trả {ok} hoặc {ok:false, error}.
  try {
    const resp = await fetch(url, { credentials: "include" });
    if (!resp.ok) return { ok: false, error: "fetch HTTP " + resp.status };
    const blob = await resp.blob();
    const blobUrl = URL.createObjectURL(blob);
    const id = await chrome.downloads.download({ url: blobUrl, filename, saveAs: !!saveAs });
    setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
    return { ok: true, filename, via: saveAs ? "saveAs" : "downloads", downloadId: id };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

async function downloadOne(meta, index) {
  if (!meta || !meta.url) return { ok: false, error: "Không lấy được link video (TikTok/IG có thể đã đổi cách nhúng video)." };
  const filename = buildFilename(meta, index || 1);
  const { askEachTime, folderName } = await getSettings();

  // 1) Đã chọn thư mục -> thử ghi qua offscreen. Ghi lỗi (hay gặp nhất là
  //    Chrome thu hồi quyền ghi sau khi mở lại Chrome / tải lại extension)
  //    thì ĐỪNG để anh mất video: tải tạm về Downloads bằng bytes tự fetch
  //    (tên chuẩn, không hộp Save As sai tên), và báo rõ cần cấp lại quyền.
  if (folderName) {
    let offscreenError = null;
    try {
      const r = await downloadViaOffscreen(meta.url, filename);
      if (r && r.ok) return { ok: true, filename, via: "folder" };
      offscreenError = (r && r.error) || "write-failed";
    } catch (e) { offscreenError = String(e && e.message || e); }
    const warn = vnOffscreenError(offscreenError);
    const fb = await downloadViaBlob(meta.url, filename, false);
    if (fb.ok) return { ok: true, filename, via: "downloads", downloadId: fb.downloadId, folderWarn: warn + " File này lưu tạm vào Downloads." };
    return { ok: false, error: warn + " Tải tạm về Downloads cũng lỗi (" + (fb.error || "?") + ").", offscreenError };
  }

  // 2) Chưa chọn thư mục -> tải về Downloads qua blob URL
  if (!askEachTime) {
    const fb = await downloadViaBlob(meta.url, filename, false);
    if (fb.ok) return fb;
  }

  // 3) Hỏi nơi lưu mỗi lần, hoặc fetch bytes thất bại -> tải thẳng (đường cuối)
  const id = await chrome.downloads.download({ url: meta.url, filename, saveAs: !!askEachTime });
  return { ok: true, filename, via: askEachTime ? "saveAs" : "downloads", downloadId: id };
}

let lastBatch = { count: 0 };

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "NAVADL_DOWNLOAD_SINGLE") {
    const idx = msg.batchIndex || 1;
    downloadOne(msg.meta, idx)
      .then((r) => sendResponse(r))
      .catch((e) => sendResponse({ ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (msg.type === "NAVADL_CHANNEL_PROGRESS") {
    // Không chuyển tiếp ở đây: tin từ content script đã tới popup trực tiếp
    // qua chrome.runtime.sendMessage. Chuyển tiếp lại sẽ gây vòng lặp vô hạn
    // (background tự nhận lại chính tin mình gửi). Xem TESTS.md.
    return false;
  }
  if (msg.type === "NAVADL_SET_FOLDER_NAME") {
    chrome.storage.local.set({ folderName: msg.name || "" }).then(() => sendResponse({ ok: true }));
    return true;
  }
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["askEachTime"]).then((s) => {
    if (s.askEachTime === undefined) chrome.storage.local.set({ askEachTime: false });
  });
});
