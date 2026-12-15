/* NavaDL popup */
"use strict";
const $ = (id) => document.getElementById(id);
const logEl = $("log");

function log(msg, isErr) {
  const li = document.createElement("li");
  if (isErr) li.className = "err";
  li.textContent = new Date().toLocaleTimeString("vi-VN") + " — " + msg;
  logEl.prepend(li);
}
function setProgress(idx, total, text) {
  $("progressWrap").hidden = false;
  $("progressText").textContent = text || "";
  $("progressFill").style.width = total ? Math.round((idx / total) * 100) + "%" : "0%";
}

const DB_NAME = "navadl", STORE = "handles", KEY = "saveDir";
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function saveDirHandle(handle) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(handle, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function getDirHandle() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function refreshPageInfo() {
  try {
    const tab = await activeTab();
    if (!tab || !tab.url || (!tab.url.includes("tiktok.com") && !tab.url.includes("instagram.com"))) {
      $("pageInfo").textContent = "Mở một video hoặc trang kênh TikTok / Instagram rồi mở lại popup này.";
      $("btnCurrent").disabled = true; $("btnChannel").disabled = true;
      return;
    }
    const info = await chrome.tabs.sendMessage(tab.id, { type: "NAVADL_GET_PAGE_INFO" });
    const platform = info.platform || (tab.url.includes("tiktok.com") ? "TikTok" : "Instagram");
    $("pageInfo").textContent = "Nền tảng: " + platform + " • Kênh: @" + (info.channel || "?") + (info.hasVideo ? " • Có video trên trang" : "");
    $("btnCurrent").disabled = false; $("btnChannel").disabled = false;
  } catch (e) {
    $("pageInfo").textContent = "Chưa đọc được tab (tải lại trang TikTok/IG rồi thử lại).";
  }
}

async function refreshFolderLabel() {
  const s = await chrome.storage.local.get(["folderName"]);
  $("folderName").textContent = "Thư mục lưu: " + (s.folderName || "mặc định (Downloads của Chrome)");
  const h = await getDirHandle().catch(() => null);
  if (h && !s.folderName) $("folderName").textContent = "Thư mục lưu: " + (h.name || "(đã chọn)");
  // Cảnh báo ngay khi mở popup nếu quyền ghi thư mục đã hết (hay gặp sau
  // khi mở lại Chrome / tải lại extension) — để anh thấy trước khi tải.
  const warnEl = $("folderWarn");
  if (warnEl) {
    if (h) {
      const perm = await h.queryPermission({ mode: "readwrite" }).catch(() => "denied");
      if (perm !== "granted") {
        warnEl.hidden = false;
        warnEl.textContent = "⚠️ Quyền ghi vào thư mục '" + (h.name || "") + "' đã hết — bấm 'Cho phép lại thư mục đã chọn' (và Allow khi Chrome hỏi). Nếu vẫn không được thì bấm 'Chọn thư mục lưu' và chọn lại đúng thư mục đó.";
      } else warnEl.hidden = true;
    } else warnEl.hidden = true;
  }
}

$("btnFolder").addEventListener("click", async () => {
  try {
    if (!window.showDirectoryPicker) { log("Trình duyệt này không hỗ trợ chọn thư mục. File sẽ lưu vào Downloads.", true); return; }
    const dir = await window.showDirectoryPicker({ mode: "readwrite" });
    // Xin quyền ghi NGAY trong cú bấm này (có user gesture) — để sau này
    // offscreen ghi được mà không cần hỏi lại.
    const perm = await dir.requestPermission({ mode: "readwrite" }).catch(() => "denied");
    if (perm !== "granted") { log("Chưa cấp quyền ghi vào thư mục này — bấm Allow khi Chrome hỏi.", true); return; }
    await saveDirHandle(dir);
    await chrome.storage.local.set({ folderName: dir.name });
    await chrome.runtime.sendMessage({ type: "NAVADL_SET_FOLDER_NAME", name: dir.name }).catch(() => {});
    $("folderName").textContent = "Thư mục lưu: " + dir.name;
    log("Đã chọn thư mục: " + dir.name + " (đã cấp quyền ghi).");
  } catch (e) {
    if (e && e.name === "AbortError") return; // anh bấm Hủy
    log("Không chọn được thư mục: " + (e && e.message || e), true);
  }
});

// Cho phép lại thư mục đã chọn (sau khi mở lại Chrome, quyền có thể bị thu hồi)
$("btnRegrant").addEventListener("click", async () => {
  try {
    const dir = await getDirHandle();
    if (!dir) { log("Chưa chọn thư mục nào — bấm 'Chọn thư mục lưu' trước.", true); return; }
    const cur = await dir.queryPermission({ mode: "readwrite" }).catch(() => "denied");
    if (cur === "denied") { log("Quyền ghi đã bị chặn hẳn — bấm 'Chọn thư mục lưu' và chọn lại đúng thư mục đó để cấp quyền mới.", true); return; }
    const perm = await dir.requestPermission({ mode: "readwrite" }).catch(() => "denied");
    if (perm === "granted") log("Đã cấp lại quyền ghi vào thư mục: " + (dir.name || ""));
    else log("Chưa cấp được quyền — bấm Allow khi Chrome hỏi. Nếu không thấy hộp hỏi thì bấm 'Chọn thư mục lưu' và chọn lại thư mục.", true);
  } catch (e) { log("Không cấp lại được quyền: " + (e && e.message || e), true); }
});

// Kiểm tra ghi thư mục: ghi 1 file thử navadl-test.txt, báo rõ OK hay lỗi gì.
// Dùng để chẩn đoán nhanh khi tải video vẫn hỏi nơi lưu / lỗi.
$("btnTestFolder").addEventListener("click", async () => {
  try {
    const dir = await getDirHandle();
    if (!dir) { log("Chưa chọn thư mục nào — bấm 'Chọn thư mục lưu' trước.", true); return; }
    let perm = await dir.queryPermission({ mode: "readwrite" });
    if (perm !== "granted") perm = await dir.requestPermission({ mode: "readwrite" }).catch(() => "denied");
    if (perm !== "granted") { log("Chưa cấp được quyền ghi vào thư mục — bấm Allow khi Chrome hỏi.", true); return; }
    const fh = await dir.getFileHandle("navadl-test.txt", { create: true });
    const w = await fh.createWritable();
    await w.write("NavaDL test " + new Date().toISOString());
    await w.close();
    log("Ghi thử OK vào thư mục: " + (dir.name || "") + " (file navadl-test.txt).");
  } catch (e) { log("Ghi thử LỖI: " + (e && e.message || e), true); }
});

$("btnSettings").addEventListener("click", async () => {
  await chrome.tabs.create({ url: "chrome://settings/downloads" });
});

$("askEach").addEventListener("change", async (e) => {
  await chrome.storage.local.set({ askEachTime: e.target.checked });
  log(e.target.checked ? "Bật: hỏi nơi lưu mỗi lần tải." : "Tắt: hỏi nơi lưu mỗi lần tải.");
});

$("btnCurrent").addEventListener("click", async () => {
  $("btnCurrent").disabled = true;
  try {
    const tab = await activeTab();
    const r = await chrome.tabs.sendMessage(tab.id, { type: "NAVADL_DOWNLOAD_CURRENT" });
    if (r && r.ok) { log("Đã tải: " + r.filename + " (" + r.via + ")" + (r.folderWarn ? " — " + r.folderWarn : "")); setProgress(1, 1, "Xong: " + r.filename); }
    else log("Tải lỗi: " + (r && r.error || "không rõ nguyên nhân"), true);
  } catch (e) { log("Tải lỗi: " + (e && e.message || e), true); }
  $("btnCurrent").disabled = false;
});

$("btnChannel").addEventListener("click", async () => {
  const count = Math.max(1, Math.min(200, parseInt($("count").value, 10) || 10));
  $("count").value = count;
  $("btnChannel").disabled = true; $("btnStop").disabled = false;
  setProgress(0, count, "Đang thu thập danh sách video…");
  log("Bắt đầu tải cả kênh: " + count + " video.");
  try {
    const tab = await activeTab();
    await chrome.tabs.sendMessage(tab.id, { type: "NAVADL_START_CHANNEL", count });
  } catch (e) { log("Không gửi được lệnh: " + (e && e.message || e) + " — thử tải lại trang.", true); }
});

$("btnStop").addEventListener("click", async () => {
  try {
    const tab = await activeTab();
    await chrome.tabs.sendMessage(tab.id, { type: "NAVADL_STOP_CHANNEL" });
    log("Đã gửi lệnh dừng.");
  } catch (e) {}
  $("btnStop").disabled = true; $("btnChannel").disabled = false;
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== "NAVADL_CHANNEL_PROGRESS") return;
  if (msg.stage === "downloading") setProgress(msg.index, msg.total, msg.text);
  else if (msg.stage === "collected") setProgress(0, msg.total, msg.text);
  else setProgress(msg.index || 0, msg.total || 0, msg.text);
  if (msg.stage === "done" || msg.stage === "error" || msg.stage === "stopped") {
    $("btnChannel").disabled = false; $("btnStop").disabled = true;
  }
  log(msg.text, msg.stage === "error");
});

// Khởi tạo
chrome.storage.local.get(["askEachTime"]).then((s) => { $("askEach").checked = !!s.askEachTime; });
refreshPageInfo();
refreshFolderLabel();
