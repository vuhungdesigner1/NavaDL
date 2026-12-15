/* NavaDL background service worker (MV3)
   - Nhận yêu cầu tải, đặt tên file chuẩn, chọn đường tải:
     (1) có thư mục đã chọn -> offscreen document ghi file qua File System Access API
     (2) không có / ghi lỗi -> chrome.downloads.download (thư mục Downloads mặc định)
   - Checkbox "Hỏi nơi lưu mỗi lần tải" -> saveAs: true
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

async function downloadOne(meta, index) {
  if (!meta || !meta.url) return { ok: false, error: "Không lấy được link video (TikTok/IG có thể đã đổi cách nhúng video)." };
  const filename = buildFilename(meta, index || 1);
  const { askEachTime } = await getSettings();

  // 1) Hỏi nơi lưu mỗi lần -> hộp thoại Save As của Chrome
  if (askEachTime) {
    const id = await chrome.downloads.download({ url: meta.url, filename, saveAs: true });
    return { ok: true, filename, via: "saveAs", downloadId: id };
  }

  // 2) Đã chọn thư mục -> ghi qua offscreen + File System Access API
  let offscreenError = null;
  try {
    const r = await downloadViaOffscreen(meta.url, filename);
    if (r && r.ok) return { ok: true, filename, via: "folder" };
    offscreenError = (r && r.error) || "write-failed";
    // ghi lỗi -> rơi xuống fallback, không báo lỗi vội
  } catch (e) { offscreenError = String(e && e.message || e); }

  // 3) Fallback: chrome.downloads vào thư mục Downloads mặc định
  // LƯU Ý: nếu Chrome đang bật Settings > Downloads > "Ask where to save each
  // file before downloading" thì dù saveAs:false Chrome vẫn hiện hộp Save As,
  // và tên gợi ý lúc đó Chrome lấy từ link TikTok (dạng UUID, không .mp4) chứ
  // không dùng tên chuẩn mình đặt. Cách tắt: xem popup > "Mở cài đặt Downloads".
  const settings = await getSettings();
  const id = await chrome.downloads.download({ url: meta.url, filename, saveAs: false });
  return { ok: true, filename, via: "downloads", downloadId: id,
    warnFolder: !!(settings.folderName && offscreenError),
    offscreenError: offscreenError || undefined };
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
